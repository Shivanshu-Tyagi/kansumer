const request = require('supertest');
const app = require('../index');
const db = require('./helpers/db');
const SellerOrder = require('../models/SellerOrder');
const Complaint = require('../models/Complaint');
const ReturnCase = require('../models/ReturnCase');
const Order = require('../models/Order');
const { createSeller, createBrand, createProduct, createCustomer, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

// Same shape as tests/sla.test.js's makeOverdueSellerOrder — a real Order
// plus one SellerOrder past its dispatchDeadline and still undispatched.
const makeSellerOrder = async (seller, product, { hoursOverdue = 1, status = 'pending' } = {}) => {
  const customer = await createCustomer();
  const order = await Order.create({
    userId: customer._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    totalAmount: product.price,
    finalAmount: product.price,
    shippingAddress: { name: 'x', phone: '9999999999', street: 'x', city: 'x', state: 'x', zipCode: '400001' },
  });
  const sellerOrder = await SellerOrder.create({
    order: order._id,
    seller: seller._id,
    items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: product.price, total: product.price }],
    subtotal: product.price,
    commissionPercent: 2,
    commissionAmount: 0,
    payableAmount: product.price,
    status,
    dispatchDeadline: new Date(Date.now() - hoursOverdue * 60 * 60 * 1000),
    slaViolatedAt: null,
  });
  return { customer, order, sellerOrder };
};

describe('GET /api/seller/stats — Next Actions fields', () => {
  it('counts an undispatched order past its dispatch deadline as overdue', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeSellerOrder(seller, product, { hoursOverdue: 1, status: 'pending' });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.dispatchOverdueCount).toBe(1);
  });

  it('does not count an order whose dispatch deadline has not passed yet', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeSellerOrder(seller, product, { hoursOverdue: -5, status: 'pending' }); // deadline is 5h in the future

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.dispatchOverdueCount).toBe(0);
  });

  it('does not count an overdue order that has already shipped', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    await makeSellerOrder(seller, product, { hoursOverdue: 1, status: 'shipped' });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.dispatchOverdueCount).toBe(0);
  });

  it('counts an open complaint against this seller', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const { customer, order, sellerOrder } = await makeSellerOrder(seller, product, { hoursOverdue: -5 });

    await Complaint.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: seller._id,
      category: 'other',
      description: 'Item arrived damaged.',
      status: 'open',
    });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.openComplaintsCount).toBe(1);
  });

  it('does not count a resolved complaint against this seller', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const { customer, order, sellerOrder } = await makeSellerOrder(seller, product, { hoursOverdue: -5 });

    await Complaint.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: seller._id,
      category: 'other',
      description: 'Item arrived damaged, later fixed.',
      status: 'resolved',
      resolvedAt: new Date(),
    });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.openComplaintsCount).toBe(0);
  });

  it('counts a return request awaiting this seller\'s approve/reject decision', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const { customer, order, sellerOrder } = await makeSellerOrder(seller, product, { hoursOverdue: -5 });

    await ReturnCase.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: seller._id,
      reason: 'Wrong size delivered',
      status: 'requested',
    });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pendingReturnsCount).toBe(1);
  });

  it('does not count a return past the requested stage (already approved/rejected/etc.)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const { customer, order, sellerOrder } = await makeSellerOrder(seller, product, { hoursOverdue: -5 });

    await ReturnCase.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: seller._id,
      reason: 'Already decided on',
      status: 'approved',
    });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pendingReturnsCount).toBe(0);
  });

  it('never counts another seller\'s overdue orders, open complaints, or pending returns', async () => {
    const seller = await createSeller();
    const otherSeller = await createSeller();
    const brand = await createBrand(seller._id);
    const otherBrand = await createBrand(otherSeller._id);
    const product = await createProduct({ seller, brand });
    const otherProduct = await createProduct({ seller: otherSeller, brand: otherBrand });

    // Nothing overdue/open/pending for `seller`, but plenty for `otherSeller`.
    const { customer, order, sellerOrder } = await makeSellerOrder(otherSeller, otherProduct, {
      hoursOverdue: 1,
      status: 'pending',
    });
    await Complaint.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: otherSeller._id,
      category: 'other',
      description: 'Complaint against the other seller.',
      status: 'open',
    });
    await ReturnCase.create({
      order: order._id,
      sellerOrder: sellerOrder._id,
      customer: customer._id,
      seller: otherSeller._id,
      reason: 'Return against the other seller.',
      status: 'requested',
    });

    const token = tokenFor(seller);
    const res = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.dispatchOverdueCount).toBe(0);
    expect(res.body.data.openComplaintsCount).toBe(0);
    expect(res.body.data.pendingReturnsCount).toBe(0);

    // Sanity-check the other seller really does see their own counts.
    const otherToken = tokenFor(otherSeller);
    const otherRes = await request(app).get('/api/seller/stats').set('Authorization', `Bearer ${otherToken}`);
    expect(otherRes.body.data.dispatchOverdueCount).toBe(1);
    expect(otherRes.body.data.openComplaintsCount).toBe(1);
    expect(otherRes.body.data.pendingReturnsCount).toBe(1);
  });
});
