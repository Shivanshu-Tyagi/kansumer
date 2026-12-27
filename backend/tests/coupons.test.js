const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const orderService = require('../services/orderService');
const Coupon = require('../models/Coupon');
const Cart = require('../models/Cart');
const {
  createCustomer, createSeller, createBrand, createProduct, addToCart, testShippingAddress, tokenFor,
} = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const couponBody = (overrides = {}) => ({
  code: 'SAVE10',
  discountType: 'percentage',
  discountValue: 10,
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  ...overrides,
});

describe('coupon validation', () => {
  it('rejects a percentage discount above 100 on create and update', async () => {
    const seller = await createSeller();
    const token = tokenFor(seller);

    const bad = await request(app).post('/api/seller/coupons').set('Authorization', `Bearer ${token}`)
      .send(couponBody({ discountValue: 150 }));
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/seller/coupons').set('Authorization', `Bearer ${token}`)
      .send(couponBody());
    expect(ok.status).toBe(201);

    const upd = await request(app).put(`/api/seller/coupons/${ok.body.data._id}`).set('Authorization', `Bearer ${token}`)
      .send({ discountValue: 150 });
    expect(upd.status).toBe(400);
  });

  it('does not let a seller edit usedCount via PUT', async () => {
    const seller = await createSeller();
    const token = tokenFor(seller);
    const created = await request(app).post('/api/seller/coupons').set('Authorization', `Bearer ${token}`)
      .send(couponBody());
    const upd = await request(app).put(`/api/seller/coupons/${created.body.data._id}`).set('Authorization', `Bearer ${token}`)
      .send({ usedCount: 0, seller: null });
    expect(upd.status).toBe(400);
  });
});

describe('perUserLimit', () => {
  it('blocks a second use by the same customer but allows a different customer', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 500, stock: 10 });
    await Coupon.create({
      code: 'ONCE', discountType: 'percentage', discountValue: 10,
      expiresAt: new Date(Date.now() + 86400000), usageLimit: 10, perUserLimit: 1,
    });

    const a = await createCustomer();
    await addToCart(a._id, product, 1);
    await orderService.createOrder(a._id, { shippingAddress: testShippingAddress(), couponCode: 'ONCE' });

    await Cart.deleteMany({ userId: a._id });
    await addToCart(a._id, product, 1);
    await expect(
      orderService.createOrder(a._id, { shippingAddress: testShippingAddress(), couponCode: 'ONCE' }),
    ).rejects.toThrow(/already used this coupon/);

    const b = await createCustomer();
    await addToCart(b._id, product, 1);
    const order = await orderService.createOrder(b._id, { shippingAddress: testShippingAddress(), couponCode: 'ONCE' });
    expect(order.couponCode).toBe('ONCE');
  });
});

describe('admin platform coupons', () => {
  const { createAdmin } = require('./helpers/factories');
  const SellerOrder = require('../models/SellerOrder');
  const body = (overrides = {}) => ({
    code: 'PLAT10', discountType: 'percentage', discountValue: 10, minOrderAmount: 0,
    expiresAt: new Date(Date.now() + 86400000).toISOString(), usageLimit: 5, perUserLimit: 1, ...overrides,
  });

  it('an admin can create, list, deactivate and delete a platform coupon; customers cannot manage them', async () => {
    const admin = await createAdmin();
    const token = tokenFor(admin, 'admin');
    const auth = (r) => r.set('Authorization', `Bearer ${token}`);

    const created = await auth(request(app).post('/api/coupons')).send(body());
    expect(created.status).toBe(201);
    expect(created.body.data.seller).toBeNull();
    expect((await auth(request(app).post('/api/coupons')).send(body())).status).toBeGreaterThanOrEqual(400); // duplicate code
    expect((await auth(request(app).post('/api/coupons')).send(body({ code: 'BAD', discountValue: 150 }))).status).toBe(400);

    const list = await auth(request(app).get('/api/coupons'));
    expect(list.body.coupons.map((c) => c.code)).toContain('PLAT10');

    const id = created.body.data._id;
    const off = await auth(request(app).put(`/api/coupons/${id}`)).send({ isActive: false });
    expect(off.body.data.isActive).toBe(false);
    expect((await auth(request(app).delete(`/api/coupons/${id}`))).status).toBe(200);

    const customer = await createCustomer();
    const denied = await request(app).get('/api/coupons').set('Authorization', `Bearer ${tokenFor(customer)}`);
    expect(denied.status).toBeGreaterThanOrEqual(401);
  });

  it('a platform coupon lowers the customer total but NOT the seller payable, and stops working once deactivated', async () => {
    const admin = await createAdmin();
    const token = tokenFor(admin, 'admin');
    await request(app).post('/api/coupons').set('Authorization', `Bearer ${token}`).send(body({ discountValue: 20 }));

    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, price: 1000, stock: 10 });
    const customer = await createCustomer();
    await addToCart(customer._id, product, 1);

    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress(), couponCode: 'PLAT10' });
    expect(order.discountAmount).toBe(200);
    const so = await SellerOrder.findOne({ order: order._id });
    expect(so.subtotal).toBe(1000); // seller still earns on the full price — the platform absorbed the discount

    await Coupon.updateOne({ code: 'PLAT10' }, { isActive: false });
    await Cart.deleteMany({ userId: customer._id });
    await addToCart(customer._id, product, 1);
    await expect(orderService.createOrder(customer._id, { shippingAddress: testShippingAddress(), couponCode: 'PLAT10' }))
      .rejects.toThrow(/Invalid coupon code/);
  });
});
