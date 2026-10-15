const db = require('./helpers/db');
const complaintService = require('../services/complaintService');
const mailService = require('../services/mailService');
const Complaint = require('../models/Complaint');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const { createCustomer, createSeller, createBrand, createProduct, createAdmin, testShippingAddress } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

/**
 * Unlike returns, a complaint can be raised at any sub-order status (not
 * just 'delivered') — this helper deliberately defaults to 'pending' to
 * prove that's still true after this session's changes.
 */
const makeOrder = async ({ status = 'pending', price = 1000 } = {}) => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  const product = await createProduct({ seller, brand, price });
  const customer = await createCustomer();

  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price, total: price }],
    totalAmount: price,
    finalAmount: price,
    shippingAddress: testShippingAddress(),
  });

  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price, total: price }],
    subtotal: price,
    payableAmount: price,
    status,
  });

  return { customer, seller, product, order, sellerOrder };
};

const asCustomer = (customer) => ({ user: customer, userType: 'customer' });
const asSeller = (seller) => ({ user: seller, userType: 'seller' });
const asAdmin = (admin) => ({ user: admin, userType: 'admin' });

describe('complaintService.create', () => {
  it('can be raised on a sub-order that is not delivered — no eligibility window like returns', async () => {
    const { customer, sellerOrder } = await makeOrder({ status: 'pending' });

    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'delivery_delay',
      description: 'Still not shipped after a week',
    });

    expect(complaint.status).toBe('open');
    expect(complaint.category).toBe('delivery_delay');
  });

  it('rejects a sellerOrder that does not belong to the caller', async () => {
    const { sellerOrder } = await makeOrder();
    const otherCustomer = await createCustomer();

    await expect(
      complaintService.create(otherCustomer._id, { sellerOrderId: sellerOrder._id, category: 'other', description: 'Not mine' }),
    ).rejects.toThrow('Order not found');
  });
});

describe('complaintService.addMessage — thread visibility', () => {
  it('lets customer, seller and admin all post into the same thread', async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'wrong_item',
      description: 'Received the wrong SKU',
    });

    await complaintService.addMessage(complaint._id, asSeller(seller), 'Apologies — sending the correct item now.');
    await complaintService.addMessage(complaint._id, asCustomer(customer), 'Thank you, appreciated.');
    const admin = await createAdmin();
    const afterAdmin = await complaintService.addMessage(complaint._id, asAdmin(admin), 'Admin note: monitoring this case.');

    expect(afterAdmin.messages).toHaveLength(3);
    expect(afterAdmin.messages.map((m) => m.authorType)).toEqual(['seller', 'customer', 'admin']);
  });

  it('rejects a message from someone who is neither the customer, the seller, nor an admin', async () => {
    const { customer, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });

    const otherSeller = await createSeller();
    await expect(
      complaintService.addMessage(complaint._id, asSeller(otherSeller), 'Not my complaint'),
    ).rejects.toThrow('Complaint not found');
  });
});

describe('complaintService.resolve', () => {
  it('lets the seller resolve their own complaint', async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });

    const resolved = await complaintService.resolve(complaint._id, asSeller(seller), 'Refund issued via return flow');
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolution).toBe('Refund issued via return flow');
    expect(resolved.resolvedAt).toBeTruthy();
  });

  it('lets admin resolve a complaint too', async () => {
    const { customer, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });

    const admin = await createAdmin();
    const resolved = await complaintService.resolve(complaint._id, asAdmin(admin), 'Handled directly');
    expect(resolved.status).toBe('resolved');
  });
});

describe('complaintService.escalate', () => {
  it('is admin-only', async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'seller_unresponsive',
      description: 'No response in days',
    });

    await expect(complaintService.escalate(complaint._id, asSeller(seller))).rejects.toThrow(
      'Not authorized to perform this action',
    );
    await expect(complaintService.escalate(complaint._id, asCustomer(customer))).rejects.toThrow(
      'Not authorized to perform this action',
    );

    const admin = await createAdmin();
    const escalated = await complaintService.escalate(complaint._id, asAdmin(admin));
    expect(escalated.status).toBe('escalated');
    expect(String(escalated.assignedTo)).toBe(String(admin._id));
  });

  // Escalating used to change the status with no notification at all — the
  // customer had no way to know their complaint had moved unless they
  // happened to check back. notifyAsync is fire-and-forget by design (see
  // its other call sites in complaintService.js), so it's spied rather than
  // awaited — this asserts the call was made with the right key/recipient,
  // not that an email physically left the building (no live mail
  // credentials exist in this environment, same as every other notification
  // in this codebase).
  it('notifies the customer once their complaint is escalated', async () => {
    const { customer, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'seller_unresponsive',
      description: 'No response in days',
    });

    const notifySpy = jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    const admin = await createAdmin();
    await complaintService.escalate(complaint._id, asAdmin(admin));

    expect(notifySpy).toHaveBeenCalledWith(
      'complaint_escalated',
      expect.objectContaining({ to: customer.email }),
    );
    notifySpy.mockRestore();
  });
});

describe('complaintService — unauthorized access', () => {
  it('hides a complaint from an unrelated customer/seller behind a 404', async () => {
    const { customer, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });

    const otherCustomer = await createCustomer();
    await expect(complaintService.loadForActor(complaint._id, asCustomer(otherCustomer))).rejects.toThrow(
      'Complaint not found',
    );

    const otherSeller = await createSeller();
    await expect(complaintService.loadForActor(complaint._id, asSeller(otherSeller))).rejects.toThrow(
      'Complaint not found',
    );
  });
});

describe('complaintService — isOverdue', () => {
  it('is false for a fresh complaint and true once open past the configured SLA', async () => {
    const { customer, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });
    expect(complaint.isOverdue).toBe(false);

    // Backdate createdAt past the default 48h SLA (see PlatformSettings.complaintSlaHours)
    // — via the raw driver, since Mongoose's `timestamps: true` deliberately
    // strips `createdAt` out of update operations to protect it.
    await Complaint.collection.updateOne({ _id: complaint._id }, { $set: { createdAt: new Date(Date.now() - 72 * 60 * 60 * 1000) } });
    const reloaded = await complaintService.loadForActor(complaint._id, asCustomer(customer));
    expect(reloaded.isOverdue).toBe(true);
  });

  it('is never overdue once resolved', async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const complaint = await complaintService.create(customer._id, {
      sellerOrderId: sellerOrder._id,
      category: 'other',
      description: 'The item has a problem',
    });
    await Complaint.collection.updateOne({ _id: complaint._id }, { $set: { createdAt: new Date(Date.now() - 72 * 60 * 60 * 1000) } });
    const resolved = await complaintService.resolve(complaint._id, asSeller(seller), 'Done');
    expect(resolved.isOverdue).toBe(false);
  });
});

describe('complaintService — filing rules', () => {
  const file = (customer, sellerOrder, over = {}) =>
    complaintService.create(customer._id, { sellerOrderId: sellerOrder._id, category: 'other', description: 'The item has a problem', ...over });

  it('rejects a too-short description and an unknown category', async () => {
    const { customer, sellerOrder } = await makeOrder();
    await expect(file(customer, sellerOrder, { description: 'bad' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(file(customer, sellerOrder, { category: 'nonsense' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('allows only one live complaint per seller order, but a new one after it is resolved', async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const first = await file(customer, sellerOrder);
    await expect(file(customer, sellerOrder)).rejects.toMatchObject({ statusCode: 409 });
    await complaintService.resolve(first._id, asSeller(seller), 'Replacement sent');
    await expect(file(customer, sellerOrder)).resolves.toMatchObject({ status: 'open' });
  });
});

describe('complaintService — life after resolution', () => {
  const setup = async () => {
    const { customer, seller, sellerOrder } = await makeOrder();
    const c = await complaintService.create(customer._id, { sellerOrderId: sellerOrder._id, category: 'other', description: 'The item has a problem' });
    return { customer, seller, id: c._id };
  };

  it('stops a double resolve and any reply into a resolved thread', async () => {
    const { customer, seller, id } = await setup();
    await complaintService.resolve(id, asSeller(seller), 'Fixed');
    await expect(complaintService.resolve(id, asSeller(seller), 'Fixed again')).rejects.toMatchObject({ statusCode: 409 });
    await expect(complaintService.addMessage(id, asCustomer(customer), 'hello?')).rejects.toMatchObject({ statusCode: 409 });
  });

  it('records when the seller first replied', async () => {
    const { customer, seller, id } = await setup();
    await complaintService.addMessage(id, asCustomer(customer), 'Any news?');
    expect((await Complaint.findById(id)).firstResponseAt).toBeUndefined();
    await complaintService.addMessage(id, asSeller(seller), 'Looking into it');
    expect((await Complaint.findById(id)).firstResponseAt).toBeInstanceOf(Date);
  });

  it('lets only the customer reopen a resolved complaint, with a reason, and restarts the overdue clock', async () => {
    const { customer, seller, id } = await setup();
    await expect(complaintService.reopen(id, asCustomer(customer), 'still broken')).rejects.toMatchObject({ statusCode: 409 }); // not resolved yet
    await complaintService.resolve(id, asSeller(seller), 'Fixed');
    await Complaint.updateOne({ _id: id }, { createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000) });
    await expect(complaintService.reopen(id, asSeller(seller), 'still broken')).rejects.toMatchObject({ statusCode: 404 });
    await expect(complaintService.reopen(id, asCustomer(customer), 'no')).rejects.toMatchObject({ statusCode: 400 });
    const reopened = await complaintService.reopen(id, asCustomer(customer), 'It is still broken');
    expect(reopened).toMatchObject({ status: 'open', reopenCount: 1, isOverdue: false });
    expect(reopened.messages.at(-1).message).toBe('Reopened: It is still broken');
  });

  it('limits reopening by count and by time', async () => {
    const { customer, seller, id } = await setup();
    for (let i = 0; i < 2; i++) {
      await complaintService.resolve(id, asSeller(seller), 'Fixed');
      await complaintService.reopen(id, asCustomer(customer), 'Not fixed really');
    }
    await complaintService.resolve(id, asSeller(seller), 'Fixed');
    await expect(complaintService.reopen(id, asCustomer(customer), 'Not fixed again')).rejects.toMatchObject({ statusCode: 409 });

    const second = await setup();
    await complaintService.resolve(second.id, asSeller(second.seller), 'Fixed');
    await Complaint.updateOne({ _id: second.id }, { resolvedAt: new Date(Date.now() - 8 * 24 * 3600 * 1000) });
    await expect(complaintService.reopen(second.id, asCustomer(second.customer), 'Not fixed')).rejects.toMatchObject({ statusCode: 409 });
  });
});
