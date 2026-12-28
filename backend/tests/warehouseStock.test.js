const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const orderService = require('../services/orderService');
const SellerOrder = require('../models/SellerOrder');
const SellerProfile = require('../models/SellerProfile');
const Product = require('../models/Product');
const { createCustomer, createSeller, createBrand, createProduct, addToCart, testShippingAddress, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const CATEGORY = 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes';
const loc = (locationId, name, isDefault = false) => ({ locationId, name, isDefault, isActive: true, addressLine1: 'x', city: 'Jaipur', state: 'Rajasthan', pincode: '302001', contactPerson: 'A', mobile: '9999999999' });

const sellerWith = async (...locations) => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  await SellerProfile.create({ user: seller._id, pickupLocations: locations });
  return { seller, brand };
};
const body = (over = {}) => ({
  title: 'Handwoven cotton rug', shortDescription: 'A soft handwoven rug for living rooms.',
  longDescription: 'Handwoven from 100% cotton in a 120 x 180 cm size. Machine washable, colour-fast and easy to care for.',
  category: CATEGORY, sku: 'WH-1', price: 1500, compareAtPrice: 2000, images: ['product-rug.jpg'], dispatchTimeDays: 2, returnWindowDays: 7, ...over,
});
const rowOf = (p, id, sku = null) => p.stockByLocation.find((r) => r.locationId === id && (r.variantSku || null) === sku)?.stock;

describe('listing with warehouses', () => {
  it('needs a warehouse for sellers who have them, and only their own', async () => {
    const { seller } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const post = (b) => request(app).post('/api/products').set(auth(tokenFor(seller))).send(b);
    expect((await post(body())).status).toBe(400);
    expect((await post(body({ stock: 5, stockByLocation: [{ locationId: 'NOPE', stock: 5 }] }))).status).toBe(400);
    const ok = await post(body({ stockByLocation: [{ locationId: 'L1', stock: 6 }, { locationId: 'L2', stock: 4 }] }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.stock).toBe(10); // total derived from the warehouses
    expect(ok.body.data.stockByLocation).toHaveLength(2);
  });

  it('derives each variant\'s stock and the total from the warehouse rows', async () => {
    const { seller } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const res = await request(app).post('/api/products').set(auth(tokenFor(seller))).send(body({
      options: [{ name: 'Size', values: ['S', 'M'] }],
      variants: [{ sku: 'WH-1-S', optionValues: { Size: 'S' }, price: 1500, stock: 0 }, { sku: 'WH-1-M', optionValues: { Size: 'M' }, price: 1500, stock: 0 }],
      stockByLocation: [{ locationId: 'L1', variantSku: 'WH-1-S', stock: 3 }, { locationId: 'L2', variantSku: 'WH-1-S', stock: 2 }, { locationId: 'L1', variantSku: 'WH-1-M', stock: 4 }],
    }));
    expect(res.status).toBe(201);
    const p = await Product.findById(res.body.data._id);
    expect(p.variants.map((v) => v.stock)).toEqual([5, 4]);
    expect(p.stock).toBe(9);
  });

  it('keeps working for sellers with no warehouses (stock stays a single number)', async () => {
    const seller = await createSeller();
    await createBrand(seller._id);
    const res = await request(app).post('/api/products').set(auth(tokenFor(seller))).send(body({ stock: 7 }));
    expect(res.status).toBe(201);
    expect(res.body.data.stock).toBe(7);
  });
});

describe('editing warehouse stock', () => {
  const setup = async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const one = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 5 }] });
    const two = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 5 }, { locationId: 'L2', stock: 3 }] });
    const put = (p, data) => request(app).put(`/api/products/${p._id}`).set(auth(tokenFor(seller))).send(data);
    return { one, two, put };
  };

  it('maps a plain stock number onto the single warehouse that holds it', async () => {
    const { one, put } = await setup();
    expect((await put(one, { stock: 9 })).status).toBe(200);
    const p = await Product.findById(one._id);
    expect([p.stock, rowOf(p, 'L1')]).toEqual([9, 9]);
  });

  it('refuses a plain stock number when stock is split, but accepts it per warehouse', async () => {
    const { two, put } = await setup();
    const bad = await put(two, { stock: 20 });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/several warehouses/);
    expect((await put(two, { stock: 8 })).status).toBe(200); // same total: nothing to guess
    const ok = await put(two, { stockByLocation: [{ locationId: 'L1', stock: 1 }, { locationId: 'L2', stock: 20 }] });
    expect(ok.status).toBe(200);
    const p = await Product.findById(two._id);
    expect([p.stock, rowOf(p, 'L1'), rowOf(p, 'L2')]).toEqual([21, 1, 20]);
  });
});

describe('orders and warehouses', () => {
  const place = async (customer, seller, product, quantity) => {
    await require('../models/Cart').deleteMany({ userId: customer._id });
    await addToCart(customer._id, product, quantity);
    return orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
  };

  it('ships from a warehouse that can fill the whole order, and takes the units from there', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const product = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 1 }, { locationId: 'L2', stock: 6 }] });
    const customer = await createCustomer();
    const order = await place(customer, seller, product, 3); // default L1 only has 1 → Delhi
    const so = await SellerOrder.findOne({ order: order._id });
    expect(so).toMatchObject({ pickupLocationId: 'L2', pickupLocationName: 'Delhi', fulfilmentSplit: false });
    const p = await Product.findById(product._id);
    expect([p.stock, rowOf(p, 'L1'), rowOf(p, 'L2')]).toEqual([4, 1, 3]);
  });

  it('prefers the default warehouse when it can cover the order', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const product = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 5 }, { locationId: 'L2', stock: 9 }] });
    const order = await place(await createCustomer(), seller, product, 2);
    expect((await SellerOrder.findOne({ order: order._id })).pickupLocationId).toBe('L1');
  });

  it('splits across warehouses when none can fill it alone, flags the order, and cancelling puts units back where they came from', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const product = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 2 }, { locationId: 'L2', stock: 3 }] });
    const customer = await createCustomer();
    const order = await place(customer, seller, product, 4);
    const so = await SellerOrder.findOne({ order: order._id });
    expect(so.fulfilmentSplit).toBe(true);
    expect(so.items[0].allocations.map((a) => [a.locationId, a.quantity]).sort()).toEqual([['L1', 2], ['L2', 2]]);
    let p = await Product.findById(product._id);
    expect([p.stock, rowOf(p, 'L1'), rowOf(p, 'L2')]).toEqual([1, 0, 1]);

    await orderService.cancelOrder(order._id, customer._id);
    p = await Product.findById(product._id);
    expect([p.stock, rowOf(p, 'L1'), rowOf(p, 'L2')]).toEqual([5, 2, 3]);
  });

  it('refuses an order that exceeds the total, and leaves every warehouse untouched', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true), loc('L2', 'Delhi'));
    const product = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 1 }, { locationId: 'L2', stock: 1 }] });
    await expect(place(await createCustomer(), seller, product, 3)).rejects.toThrow(/stock/i);
    const p = await Product.findById(product._id);
    expect([p.stock, rowOf(p, 'L1'), rowOf(p, 'L2')]).toEqual([2, 1, 1]);
  });

  it('puts returned units back for an older order that recorded no warehouses', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true));
    const product = await createProduct({ seller, brand, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 4 }] });
    const inventory = require('../services/inventoryService');
    await inventory.restockItems([{ productId: product._id, quantity: 2 }]);
    const p = await Product.findById(product._id);
    expect([p.stock, rowOf(p, 'L1')]).toEqual([6, 6]);
  });
});

describe('admin orders sorting', () => {
  it('sorts by amount and by workflow status across the whole list', async () => {
    const { seller, brand } = await sellerWith(loc('L1', 'Jaipur', true));
    const customer = await createCustomer();
    const mkOrder = async (price, status) => {
      const product = await createProduct({ seller, brand, price, stock: 0, stockByLocation: [{ locationId: 'L1', stock: 5 }] });
      await require('../models/Cart').deleteMany({ userId: customer._id });
      await addToCart(customer._id, product, 1);
      const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
      await SellerOrder.updateOne({ order: order._id }, { status });
      return order;
    };
    const a = await mkOrder(100, 'delivered');
    const b = await mkOrder(900, 'pending');
    const c = await mkOrder(500, 'shipped');
    const ids = (r) => r.orders.map((o) => String(o._id));
    expect(ids(await orderService.getAllOrders({ sortBy: 'finalAmount', sortOrder: 'desc' }))[0]).toBe(String(b._id));
    expect(ids(await orderService.getAllOrders({ sortBy: 'finalAmount', sortOrder: 'asc' }))[0]).toBe(String(a._id));
    expect(ids(await orderService.getAllOrders({ sortBy: 'status', sortOrder: 'asc' }))).toEqual([b, c, a].map((o) => String(o._id)));
    expect(ids(await orderService.getAllOrders({ sortBy: 'status', sortOrder: 'desc', limit: 1 }))).toEqual([String(a._id)]);
  });
});

describe('admin product list sorting', () => {
  it('sorts the review queue by seller name across pages', async () => {
    const mk = async (businessName) => {
      const seller = await createSeller({ businessName });
      const brand = await createBrand(seller._id);
      return createProduct({ seller, brand });
    };
    const c = await mk('Charlie Co'); const a = await mk('Alpha Co'); const b = await mk('Bravo Co');
    const productService = require('../services/productService');
    const run = (opts) => productService.getProducts({ sortBy: 'seller', status: 'approved', isActive: 'all', ...opts }, null, { isStaff: true });
    const names = async (opts) => (await run(opts)).products.map((p) => p.seller.businessName);
    expect(await names({ sortOrder: 'asc' })).toEqual(['Alpha Co', 'Bravo Co', 'Charlie Co']);
    expect(await names({ sortOrder: 'desc', limit: 2 })).toEqual(['Charlie Co', 'Bravo Co']);
    expect(await names({ sortOrder: 'asc', limit: 2, page: 2 })).toEqual(['Charlie Co']);
  });
});
