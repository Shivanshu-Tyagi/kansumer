const mongoose = require('mongoose');
const db = require('./helpers/db');
const orderService = require('../services/orderService');
const Product = require('../models/Product');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const {
  createCustomer,
  createSeller,
  createBrand,
  createProduct,
  createAdmin,
  addToCart,
  testShippingAddress,
} = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('orderService.createOrder — happy path', () => {
  it('decrements stock, splits into a SellerOrder, and owes the seller the full subtotal', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 10 });
    await addToCart(customer._id, product, 2);

    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });

    const updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.stock).toBe(8);

    const sellerOrders = await SellerOrder.find({ order: order._id });
    expect(sellerOrders).toHaveLength(1);
    expect(sellerOrders[0].subtotal).toBe(1000);
    expect(sellerOrders[0].payableAmount).toBe(1000); // no platform deduction
  });
});

describe('orderService.createOrder — concurrent checkout on the last unit of stock', () => {
  it('lets exactly one of two simultaneous buyers win, never both', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    // Only one unit exists — this is the exact scenario the Phase 1 audit
    // found broken: two customers checking out the last unit at once could
    // both succeed under a naive read-then-write stock check.
    const product = await createProduct({ seller, brand, price: 500, stock: 1 });

    const buyerA = await createCustomer();
    const buyerB = await createCustomer();
    await addToCart(buyerA._id, product, 1);
    await addToCart(buyerB._id, product, 1);

    const results = await Promise.allSettled([
      orderService.createOrder(buyerA._id, { shippingAddress: testShippingAddress() }),
      orderService.createOrder(buyerB._id, { shippingAddress: testShippingAddress() }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.message).toMatch(/insufficient stock/i);

    const finalProduct = await Product.findById(product._id);
    expect(finalProduct.stock).toBe(0);

    const orderCount = await Order.countDocuments({});
    expect(orderCount).toBe(1);
  });
});

describe('orderService.createOrder — idempotency key', () => {
  it('returns the same order for a retried request instead of creating a second one', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 5 });
    await addToCart(customer._id, product, 1);

    const idempotencyKey = 'retry-key-abc';
    const first = await orderService.createOrder(customer._id, {
      shippingAddress: testShippingAddress(),
      idempotencyKey,
    });
    // A real retry re-sends against an EMPTIED cart (createOrder clears it on
    // success) — the replay path must short-circuit before ever looking at
    // cart contents, exactly like a genuine duplicate submission would.
    const second = await orderService.createOrder(customer._id, {
      shippingAddress: testShippingAddress(),
      idempotencyKey,
    });

    expect(String(second._id)).toBe(String(first._id));
    const orderCount = await Order.countDocuments({ userId: customer._id });
    expect(orderCount).toBe(1);
  });

  it('survives two truly concurrent identical requests without double-charging stock', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 5 });
    await addToCart(customer._id, product, 1);

    const idempotencyKey = 'race-key-xyz';
    const [a, b] = await Promise.all([
      orderService.createOrder(customer._id, { shippingAddress: testShippingAddress(), idempotencyKey }),
      orderService.createOrder(customer._id, { shippingAddress: testShippingAddress(), idempotencyKey }),
    ]);

    expect(String(a._id)).toBe(String(b._id));
    const finalProduct = await Product.findById(product._id);
    expect(finalProduct.stock).toBe(4); // decremented exactly once, not twice
  });
});

// Audit finding: admin had no way to cancel or intervene on a whole Order
// at all — the customer-facing cancelOrder is hard-scoped to {_id, userId},
// so only the order's own customer could ever call it.
describe('orderService.adminCancelOrder', () => {
  it('is admin-only', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 5 });
    await addToCart(customer._id, product, 1);
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });

    await expect(
      orderService.adminCancelOrder(order._id, { user: customer, userType: 'customer' }),
    ).rejects.toThrow('Not authorized to perform this action');
  });

  it('cancels a still-pending order and restores stock, regardless of which customer placed it', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 5 });
    await addToCart(customer._id, product, 2);
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });

    const afterCheckout = await Product.findById(product._id);
    expect(afterCheckout.stock).toBe(3);

    const admin = await createAdmin();
    const cancelled = await orderService.adminCancelOrder(order._id, { user: admin, userType: 'admin' });
    expect(cancelled.orderStatus).toBe('cancelled');

    const restoredProduct = await Product.findById(product._id);
    expect(restoredProduct.stock).toBe(5);

    const sellerOrder = await SellerOrder.findOne({ order: order._id });
    expect(sellerOrder.status).toBe('cancelled');
    expect(sellerOrder.cancelledAt).toBeTruthy();
  });

  it('refuses to cancel once every seller sub-order has already shipped', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 5 });
    await addToCart(customer._id, product, 1);
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });

    await SellerOrder.updateOne({ order: order._id }, { status: 'shipped', shippedAt: new Date() });

    const admin = await createAdmin();
    await expect(
      orderService.adminCancelOrder(order._id, { user: admin, userType: 'admin' }),
    ).rejects.toThrow('This order can no longer be cancelled — every seller sub-order has already shipped.');
  });
});
