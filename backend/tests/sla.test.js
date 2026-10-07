const db = require('./helpers/db');
const { runDispatchSlaSweep } = require('../jobs/slaEnforcement');
const SellerOrder = require('../models/SellerOrder');
const SellerProfile = require('../models/SellerProfile');
const Order = require('../models/Order');
const { createSeller, createBrand, createProduct, createCustomer } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const makeOverdueSellerOrder = async (seller, product, { hoursOverdue = 1 } = {}) => {
  const customer = await createCustomer();
  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    totalAmount: product.price,
    finalAmount: product.price,
    shippingAddress: { name: 'x', phone: '9999999999', street: 'x', city: 'x', state: 'x', zipCode: '400001' },
  });
  return SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    subtotal: product.price,
    commissionPercent: 2,
    commissionAmount: 0,
    payableAmount: product.price,
    status: 'pending',
    dispatchDeadline: new Date(Date.now() - hoursOverdue * 60 * 60 * 1000),
    slaViolatedAt: null,
  });
};

describe('runDispatchSlaSweep', () => {
  it('claims an overdue undispatched order and records the violation on the seller profile', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const sellerOrder = await makeOverdueSellerOrder(seller, product);

    const result = await runDispatchSlaSweep();
    expect(result.violations).toBe(1);

    const updated = await SellerOrder.findById(sellerOrder._id);
    expect(updated.slaViolatedAt).not.toBeNull();

    const profile = await SellerProfile.findOne({ user: seller._id });
    expect(profile.slaRecord.dispatchViolationCount).toBe(1);
  });

  it('ignores an order that is not yet past its dispatch deadline', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeOverdueSellerOrder(seller, product, { hoursOverdue: -5 }); // deadline is 5 hours in the future

    const result = await runDispatchSlaSweep();
    expect(result.violations).toBe(0);
  });

  it('never double-counts the same order on a second run (already claimed)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeOverdueSellerOrder(seller, product);

    await runDispatchSlaSweep();
    const second = await runDispatchSlaSweep();
    expect(second.violations).toBe(0); // already claimed by the first run

    const profile = await SellerProfile.findOne({ user: seller._id });
    expect(profile.slaRecord.dispatchViolationCount).toBe(1);
  });

  it('never double-counts a single order under two truly concurrent sweep runs', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeOverdueSellerOrder(seller, product);

    const [a, b] = await Promise.all([runDispatchSlaSweep(), runDispatchSlaSweep()]);
    // Exactly one of the two concurrent runs may claim it.
    expect(a.violations + b.violations).toBe(1);

    const profile = await SellerProfile.findOne({ user: seller._id });
    expect(profile.slaRecord.dispatchViolationCount).toBe(1);
  });

  it('flags the seller for review once violations cross the configured threshold', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });

    // Default threshold is 5 (PlatformSettings.slaViolationsBeforeFlag) — one
    // overdue order per sweep run, run 5 times.
    for (let i = 0; i < 5; i++) {
      await makeOverdueSellerOrder(seller, product);
      await runDispatchSlaSweep();
    }

    const profile = await SellerProfile.findOne({ user: seller._id });
    expect(profile.slaRecord.dispatchViolationCount).toBe(5);
    expect(profile.slaRecord.flaggedForReview).toBe(true);
  });
});
