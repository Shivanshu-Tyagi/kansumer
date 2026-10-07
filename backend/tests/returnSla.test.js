const db = require('./helpers/db');
const { runReturnResponseSweep, runRefundReminderSweep } = require('../jobs/returnSlaEnforcement');
const mailService = require('../services/mailService');
const ReturnCase = require('../models/ReturnCase');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const { createSeller, createBrand, createProduct, createCustomer, testShippingAddress } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => {
  jest.restoreAllMocks();
  return db.clearDatabase();
});
afterAll(() => db.disconnect());

const makeReturnCase = async ({ status = 'requested', hoursOld = 1, receivedHoursAgo = null } = {}) => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  const product = await createProduct({ seller, brand, price: 500 });
  const customer = await createCustomer();

  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
    totalAmount: 500,
    finalAmount: 500,
    shippingAddress: testShippingAddress(),
  });
  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 500, total: 500 }],
    subtotal: 500,
    commissionPercent: 2,
    commissionAmount: 10,
    payableAmount: 490,
    status: 'delivered',
    deliveredAt: new Date(),
  });

  // createdAt must be set at creation time, not via a later updateOne —
  // Mongoose's timestamps plugin only respects an explicit createdAt passed
  // into create() itself (same reason every other date-based test in this
  // suite, e.g. sla.test.js's makeOverdueSellerOrder, sets its date field
  // directly in the create() call rather than patching it afterward).
  const returnCase = await ReturnCase.create({
    order: order._id,
    sellerOrder: sellerOrder._id,
    customer: customer._id,
    seller: seller._id,
    reason: 'Wrong size delivered',
    status,
    createdAt: new Date(Date.now() - hoursOld * 60 * 60 * 1000),
    receivedAt: receivedHoursAgo !== null ? new Date(Date.now() - receivedHoursAgo * 60 * 60 * 1000) : undefined,
  });

  return { seller, customer, order, sellerOrder, returnCase };
};

describe('runReturnResponseSweep — seller reminder for a stuck return request', () => {
  it('emails the seller once and marks sellerReminderSentAt', async () => {
    const notifySpy = jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    const { seller, returnCase } = await makeReturnCase({ status: 'requested', hoursOld: 49 }); // default threshold is 48h

    const result = await runReturnResponseSweep();
    expect(result.sent).toBe(1);
    expect(notifySpy).toHaveBeenCalledWith('seller_return_overdue', expect.objectContaining({ to: seller.email }));

    const updated = await ReturnCase.findById(returnCase._id);
    expect(updated.sellerReminderSentAt).not.toBeNull();
  });

  it('ignores a return request that is not yet overdue', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'requested', hoursOld: 1 });

    const result = await runReturnResponseSweep();
    expect(result.sent).toBe(0);
  });

  it('ignores a return already past the requested stage', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'approved', hoursOld: 49 });

    const result = await runReturnResponseSweep();
    expect(result.sent).toBe(0);
  });

  it('never sends a second reminder for the same case on a later run', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'requested', hoursOld: 49 });

    await runReturnResponseSweep();
    const second = await runReturnResponseSweep();
    expect(second.sent).toBe(0);
  });

  it('never double-sends under two truly concurrent runs', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'requested', hoursOld: 49 });

    const [a, b] = await Promise.all([runReturnResponseSweep(), runReturnResponseSweep()]);
    expect(a.sent + b.sent).toBe(1);
  });
});

describe('runRefundReminderSweep — admin reminder for a refund awaiting processing', () => {
  it('emails admin once and marks adminRefundReminderSentAt', async () => {
    const notifySpy = jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    const { returnCase } = await makeReturnCase({ status: 'received', hoursOld: 100, receivedHoursAgo: 73 }); // default threshold is 72h

    const result = await runRefundReminderSweep();
    expect(result.sent).toBe(1);
    expect(notifySpy).toHaveBeenCalledWith('admin_refund_overdue', expect.any(Object));

    const updated = await ReturnCase.findById(returnCase._id);
    expect(updated.adminRefundReminderSentAt).not.toBeNull();
  });

  it('ignores a refund that is not yet overdue', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'received', hoursOld: 10, receivedHoursAgo: 1 });

    const result = await runRefundReminderSweep();
    expect(result.sent).toBe(0);
  });

  it('does not fire the requested-stage reminder for a return already at received', async () => {
    jest.spyOn(mailService, 'notifyAsync').mockImplementation(() => {});
    await makeReturnCase({ status: 'received', hoursOld: 100, receivedHoursAgo: 73 });

    const result = await runReturnResponseSweep();
    expect(result.sent).toBe(0);
  });
});
