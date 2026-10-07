const db = require('./helpers/db');
const returnService = require('../services/returnService');
const settlementService = require('../services/settlementService');
const ReturnCase = require('../models/ReturnCase');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const SettlementLedgerEntry = require('../models/SettlementLedgerEntry');
const { createCustomer, createSeller, createBrand, createProduct, createAdmin, testShippingAddress } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

/**
 * Builds a delivered order+sellerOrder pair, same shape as
 * settlement.test.js's makeDeliveredSellerOrder, with a configurable
 * delivery date so eligibility-window tests can push it outside the
 * return window.
 */
const makeDeliveredOrder = async ({ deliveredDaysAgo = 0, price = 1000 } = {}) => {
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

  const deliveredAt = new Date(Date.now() - deliveredDaysAgo * 24 * 60 * 60 * 1000);
  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price, total: price }],
    subtotal: price,
    commissionPercent: 2,
    commissionAmount: Math.round(price * 0.02),
    payableAmount: Math.round(price * 0.98),
    status: 'delivered',
    deliveredAt,
  });

  return { customer, seller, product, order, sellerOrder };
};

const asSeller = (seller) => ({ user: seller, userType: 'seller' });
const asAdmin = (admin) => ({ user: admin, userType: 'admin' });

describe('returnService.requestReturn — eligibility', () => {
  it('creates a return case for a delivered, in-window sub-order', async () => {
    const { customer, order, sellerOrder } = await makeDeliveredOrder();

    const cases = await returnService.requestReturn(order._id, customer._id, 'Wrong size');
    expect(cases).toHaveLength(1);
    expect(String(cases[0].sellerOrder)).toBe(String(sellerOrder._id));
    expect(cases[0].status).toBe('requested');
  });

  it('throws when nothing on the order is eligible (not delivered)', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const order = await Order.create({
      userId: customer._id,
      items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
      totalAmount: 500,
      finalAmount: 500,
      shippingAddress: testShippingAddress(),
    });
    await SellerOrder.create({
      order: order._id,
      seller: seller._id,
      items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
      subtotal: 500,
      commissionPercent: 2,
      commissionAmount: 10,
      payableAmount: 490,
      status: 'processing',
    });

    await expect(returnService.requestReturn(order._id, customer._id, 'Changed my mind')).rejects.toThrow(
      'No items on this order are eligible for return right now',
    );
  });

  it('throws when the sub-order was delivered outside the return window', async () => {
    const { customer, order } = await makeDeliveredOrder({ deliveredDaysAgo: 30 }); // default window is 7 days
    await expect(returnService.requestReturn(order._id, customer._id, 'Too late')).rejects.toThrow(
      'No items on this order are eligible for return right now',
    );
  });
});

describe('returnService.requestReturn — dedup guard', () => {
  it('blocks a second request while a non-rejected case is already open', async () => {
    const { customer, order } = await makeDeliveredOrder();
    await returnService.requestReturn(order._id, customer._id, 'Wrong size');

    await expect(returnService.requestReturn(order._id, customer._id, 'Trying again')).rejects.toThrow(
      'No items on this order are eligible for return right now',
    );
    const cases = await ReturnCase.find({ order: order._id });
    expect(cases).toHaveLength(1);
  });

  it('allows a fresh request after the previous case was rejected', async () => {
    const { customer, seller, order } = await makeDeliveredOrder();
    const [firstCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size');
    await returnService.reviewReturn(firstCase._id, 'rejected', 'Used item', asSeller(seller));

    const secondBatch = await returnService.requestReturn(order._id, customer._id, 'Trying again');
    expect(secondBatch).toHaveLength(1);
    expect(String(secondBatch[0]._id)).not.toBe(String(firstCase._id));

    const cases = await ReturnCase.find({ order: order._id });
    expect(cases).toHaveLength(2);
  });
});

describe('returnService — reject path', () => {
  it('records the rejection reason and blocks further progression', async () => {
    const { customer, seller, order } = await makeDeliveredOrder();
    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size');

    const rejected = await returnService.reviewReturn(returnCase._id, 'rejected', 'Outside policy', asSeller(seller));
    expect(rejected.status).toBe('rejected');
    expect(rejected.sellerDecision.rejectionReason).toBe('Outside policy');

    await expect(
      returnService.advancePickupStatus(returnCase._id, 'picked_up', asSeller(seller)),
    ).rejects.toThrow(/Cannot change status/);
    await expect(
      returnService.markReceived(returnCase._id, 'pass', '', asSeller(seller)),
    ).rejects.toThrow(/not at a stage where it can be marked received/);
  });
});

describe('returnService — inspection-fail refund gate', () => {
  it('blocks refund without override, allows it with override:true', async () => {
    const { customer, seller, order, sellerOrder } = await makeDeliveredOrder();
    await settlementService.accrueForDelivery(sellerOrder);
    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Damaged');

    await returnService.reviewReturn(returnCase._id, 'approved', '', asSeller(seller));
    await returnService.markReceived(returnCase._id, 'fail', 'Item damaged beyond resale', asSeller(seller));

    const admin = await createAdmin();
    await expect(returnService.processRefund(returnCase._id, asAdmin(admin))).rejects.toThrow(
      'Inspection failed — pass override:true to refund anyway',
    );

    const refunded = await returnService.processRefund(returnCase._id, asAdmin(admin), { override: true });
    expect(refunded.status).toBe('refunded');
  });
});

describe('returnService — full happy-path lifecycle', () => {
  it('takes a return from request through approval to a completed refund', async () => {
    const { customer, seller, order, sellerOrder } = await makeDeliveredOrder({ price: 1000 });
    await settlementService.accrueForDelivery(sellerOrder);

    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size delivered');
    expect(returnCase.status).toBe('requested');

    const approved = await returnService.reviewReturn(returnCase._id, 'approved', '', asSeller(seller));
    expect(approved.status === 'approved' || approved.status === 'pickup_scheduled').toBe(true);

    const received = await returnService.markReceived(returnCase._id, 'pass', 'Looks fine', asSeller(seller));
    expect(received.status).toBe('received');

    const admin = await createAdmin();
    const refunded = await returnService.processRefund(returnCase._id, asAdmin(admin));
    expect(refunded.status).toBe('refunded');
    expect(refunded.refundAmount).toBe(sellerOrder.payableAmount);

    const updatedSellerOrder = await SellerOrder.findById(sellerOrder._id);
    expect(updatedSellerOrder.status).toBe('returned');

    const updatedOrder = await Order.findById(order._id);
    expect(updatedOrder.paymentStatus).toBe('refunded');

    const refundEntry = await SettlementLedgerEntry.findOne({ sellerOrder: sellerOrder._id, type: 'refund' });
    expect(refundEntry).not.toBeNull();
    expect(refundEntry.amount).toBe(-sellerOrder.payableAmount);
  });
});

describe('returnService.processRefund — concurrency', () => {
  it('never double-refunds under two truly concurrent calls for the same return', async () => {
    const { customer, seller, order, sellerOrder } = await makeDeliveredOrder({ price: 1000 });
    await settlementService.accrueForDelivery(sellerOrder);

    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size delivered');
    await returnService.reviewReturn(returnCase._id, 'approved', '', asSeller(seller));
    await returnService.markReceived(returnCase._id, 'pass', 'Looks fine', asSeller(seller));

    // The exact scenario the post-order-lifecycle audit flagged: this used
    // to be a plain read-then-save, so two concurrent refund clicks could
    // both pass the eligibility check before either wrote — now guarded by
    // an atomic findOneAndUpdate claim, same pattern as
    // settlementService.accrueForDelivery's own concurrency guard above.
    const admin = await createAdmin();
    const results = await Promise.allSettled([
      returnService.processRefund(returnCase._id, asAdmin(admin)),
      returnService.processRefund(returnCase._id, asAdmin(admin)),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.message).toBe('This return has already been refunded');

    const refundEntries = await SettlementLedgerEntry.find({ sellerOrder: sellerOrder._id, type: 'refund' });
    expect(refundEntries).toHaveLength(1);

    const updatedProduct = await require('../models/Product').findById(sellerOrder.items[0].productId);
    // Factory default stock is 10 (see helpers/factories.js); this test
    // order never went through the real atomic-claim checkout path, so
    // stock was never decremented for it — a single +1 restore from the one
    // winning refund call is the only legitimate change, proving the second
    // (losing) call never reached the stock-restore loop at all.
    expect(updatedProduct.stock).toBe(11);
  });
});

describe('returnService.escalateReturn', () => {
  it('lets an admin escalate, and rejects a non-admin actor', async () => {
    const { customer, seller, order } = await makeDeliveredOrder();
    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size');

    await expect(returnService.escalateReturn(returnCase._id, asSeller(seller))).rejects.toThrow(
      'Not authorized to perform this action',
    );

    const admin = await createAdmin();
    const escalated = await returnService.escalateReturn(returnCase._id, asAdmin(admin));
    expect(escalated.escalatedAt).toBeTruthy();
    expect(String(escalated.escalatedBy)).toBe(String(admin._id));
  });
});

describe('returnService — unauthorized access', () => {
  it('hides a return case from an unrelated customer/seller behind a 404', async () => {
    const { customer, order } = await makeDeliveredOrder();
    const [returnCase] = await returnService.requestReturn(order._id, customer._id, 'Wrong size');

    const otherCustomer = await createCustomer();
    await expect(
      returnService.loadForActor(returnCase._id, { user: otherCustomer, userType: 'customer' }),
    ).rejects.toThrow('Return request not found');

    const otherSeller = await createSeller();
    await expect(returnService.loadForActor(returnCase._id, asSeller(otherSeller))).rejects.toThrow(
      'Return request not found',
    );
  });
});

describe('returnService — multi-seller order, partial eligibility', () => {
  it('creates a case for only the eligible sub-order, and rolls the order to partially_refunded once that one refunds', async () => {
    const customer = await createCustomer();
    const sellerA = await createSeller();
    const sellerB = await createSeller();
    const brandA = await createBrand(sellerA._id);
    const brandB = await createBrand(sellerB._id);
    const productA = await createProduct({ seller: sellerA, brand: brandA, price: 1000 });
    const productB = await createProduct({ seller: sellerB, brand: brandB, price: 500 });

    const order = await Order.create({
      userId: customer._id,
      items: [
        { productId: productA._id, productTitle: productA.title, quantity: 1, price: 1000, total: 1000 },
        { productId: productB._id, productTitle: productB.title, quantity: 1, price: 500, total: 500 },
      ],
      totalAmount: 1500,
      finalAmount: 1500,
      shippingAddress: testShippingAddress(),
    });

    const sellerOrderA = await SellerOrder.create({
      order: order._id,
      seller: sellerA._id,
      items: [{ productId: productA._id, productTitle: productA.title, quantity: 1, price: 1000, total: 1000 }],
      subtotal: 1000,
      commissionPercent: 2,
      commissionAmount: 20,
      payableAmount: 980,
      status: 'delivered',
      deliveredAt: new Date(),
    });
    await settlementService.accrueForDelivery(sellerOrderA);

    // Seller B's part is still in transit — not eligible for return yet.
    await SellerOrder.create({
      order: order._id,
      seller: sellerB._id,
      items: [{ productId: productB._id, productTitle: productB.title, quantity: 1, price: 500, total: 500 }],
      subtotal: 500,
      commissionPercent: 2,
      commissionAmount: 10,
      payableAmount: 490,
      status: 'shipped',
    });

    const cases = await returnService.requestReturn(order._id, customer._id, 'Changed my mind about item A');
    expect(cases).toHaveLength(1);
    expect(String(cases[0].sellerOrder)).toBe(String(sellerOrderA._id));

    await returnService.reviewReturn(cases[0]._id, 'approved', '', asSeller(sellerA));
    await returnService.markReceived(cases[0]._id, 'pass', '', asSeller(sellerA));
    const admin = await createAdmin();
    await returnService.processRefund(cases[0]._id, asAdmin(admin));

    const updatedOrder = await Order.findById(order._id);
    expect(updatedOrder.paymentStatus).toBe('partially_refunded');
  });
});
