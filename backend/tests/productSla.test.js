const request = require('./helpers/request');
const XLSX = require('xlsx');
const app = require('../index');
const db = require('./helpers/db');
const orderService = require('../services/orderService');
const returnService = require('../services/returnService');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const SellerProfile = require('../models/SellerProfile');
const Product = require('../models/Product');
const { createCustomer, createSeller, createBrand, createProduct, addToCart, testShippingAddress, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const DAY = 24 * 3600 * 1000;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const CATEGORY = 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes';
const good = (over = {}) => ({
  title: 'Handwoven cotton rug', shortDescription: 'A soft handwoven rug for living rooms.',
  longDescription: 'Handwoven from 100% cotton in a 120 x 180 cm size. Machine washable, colour-fast and easy to care for.',
  category: CATEGORY, sku: 'SLA-1', price: 1500, compareAtPrice: 2000, images: ['product-rug.jpg'], stock: 5, dispatchTimeDays: 2, returnWindowDays: 7, ...over,
});
const within = (date, days, tolMs = 60 * 1000) => Math.abs(new Date(date).getTime() - (Date.now() + days * DAY)) < tolMs;

describe('product-wise SLA — asked when listing', () => {
  it('requires dispatch time and return window, with sane limits; 0 days of returns is allowed', async () => {
    const seller = await createSeller();
    await createBrand(seller._id);
    const t = tokenFor(seller);
    const post = (body) => request(app).post('/api/products').set(auth(t)).send(body);
    const { dispatchTimeDays, ...noDispatch } = good();
    const { returnWindowDays, ...noReturn } = good({ sku: 'SLA-2' });
    const a = await post(noDispatch);
    expect(a.status).toBe(400);
    expect(JSON.stringify(a.body)).toMatch(/Dispatch time is required/);
    const b = await post(noReturn);
    expect(b.status).toBe(400);
    expect(JSON.stringify(b.body)).toMatch(/Return window is required/);
    expect((await post(good({ sku: 'SLA-3', dispatchTimeDays: 31 }))).status).toBe(400);
    expect((await post(good({ sku: 'SLA-4', returnWindowDays: 91 }))).status).toBe(400);
    expect((await post(good({ sku: 'SLA-5', dispatchTimeDays: 1.5 }))).status).toBe(400);
    const ok = await post(good({ sku: 'SLA-6', dispatchTimeDays: 0, returnWindowDays: 0 }));
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ dispatchTimeDays: 0, returnWindowDays: 0 });
  });

  it('lets the seller change them later, and leaves legacy products (no values) editable', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const t = tokenFor(seller);
    const legacy = await createProduct({ seller, brand });
    const put = (data) => request(app).put(`/api/products/${legacy._id}`).set(auth(t)).send(data);
    expect((await put({ stock: 4 })).status).toBe(200); // not forced to supply SLA on unrelated edits
    const res = await put({ dispatchTimeDays: 5, returnWindowDays: 14 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ dispatchTimeDays: 5, returnWindowDays: 14 });
    expect((await put({ dispatchTimeDays: 99 })).status).toBe(400);
  });
});

describe('product-wise SLA — what an order does with it', () => {
  it('sets the ship-by date from the slowest product in that seller\'s order, and snapshots the strictest return window', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const fast = await createProduct({ seller, brand, dispatchTimeDays: 1, returnWindowDays: 14 });
    const slow = await createProduct({ seller, brand, dispatchTimeDays: 5, returnWindowDays: 3 });
    await addToCart(customer._id, fast, 1);
    const cart = require('../models/Cart');
    const c = await cart.findOne({ userId: customer._id });
    c.items.push({ productId: slow._id, quantity: 1, price: slow.price, title: slow.title, image: '' });
    await c.save();

    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
    const so = await SellerOrder.findOne({ order: order._id });
    expect(within(so.dispatchDeadline, 5)).toBe(true); // slowest wins
    expect(so.returnWindowDays).toBe(3); // strictest wins
  });

  it('gives each seller in a multi-seller cart their own deadline', async () => {
    const customer = await createCustomer();
    const mk = async (dispatchTimeDays) => {
      const seller = await createSeller();
      const brand = await createBrand(seller._id);
      return { seller, product: await createProduct({ seller, brand, dispatchTimeDays, returnWindowDays: 7 }) };
    };
    const a = await mk(1);
    const b = await mk(6);
    await addToCart(customer._id, a.product, 1);
    const Cart = require('../models/Cart');
    const c = await Cart.findOne({ userId: customer._id });
    c.items.push({ productId: b.product._id, quantity: 1, price: b.product.price, title: b.product.title, image: '' });
    await c.save();
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
    const byOwner = Object.fromEntries((await SellerOrder.find({ order: order._id })).map((so) => [String(so.seller), so]));
    expect(within(byOwner[String(a.seller._id)].dispatchDeadline, 1)).toBe(true);
    expect(within(byOwner[String(b.seller._id)].dispatchDeadline, 6)).toBe(true);
  });

  it('falls back to the seller\'s agreement for a product that has no SLA of its own', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await SellerProfile.create({ user: seller._id, agreement: { sla: { dispatchTimeDays: 4, returnWindowDays: 10 } } });
    const legacy = await createProduct({ seller, brand }); // no per-product values
    await addToCart(customer._id, legacy, 1);
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
    const so = await SellerOrder.findOne({ order: order._id });
    expect(within(so.dispatchDeadline, 4)).toBe(true);
    expect(so.returnWindowDays).toBe(10);
  });
});

describe('product-wise SLA — returns and the product page', () => {
  const deliveredOrder = async ({ returnWindowDays, deliveredDaysAgo }) => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const order = await Order.create({
      userId: customer._id, items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 100, total: 100 }],
      totalAmount: 100, finalAmount: 100, shippingAddress: testShippingAddress(),
    });
    await SellerOrder.create({
      order: order._id, seller: seller._id, subtotal: 100, payableAmount: 98, status: 'delivered',
      deliveredAt: new Date(Date.now() - deliveredDaysAgo * DAY), returnWindowDays,
      items: [{ productId: product._id, productTitle: product.title, quantity: 1, price: 100, total: 100 }],
    });
    return { order, customer };
  };

  it('uses the window stamped on the order: open inside it, closed outside it, and never for a non-returnable product', async () => {
    const inside = await deliveredOrder({ returnWindowDays: 10, deliveredDaysAgo: 5 });
    expect(await returnService.requestReturn(inside.order._id, inside.customer._id, 'Changed my mind')).toHaveLength(1);

    const outside = await deliveredOrder({ returnWindowDays: 3, deliveredDaysAgo: 5 });
    await expect(returnService.requestReturn(outside.order._id, outside.customer._id, 'Too late')).rejects.toThrow();

    const noReturns = await deliveredOrder({ returnWindowDays: 0, deliveredDaysAgo: 0 });
    await expect(returnService.requestReturn(noReturns.order._id, noReturns.customer._id, 'Same day')).rejects.toThrow();
  });

  it('shows customers the product\'s own return window, falling back to the seller default for older products', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await SellerProfile.create({ user: seller._id, agreement: { sla: { returnWindowDays: 9 } } });
    const own = await createProduct({ seller, brand, returnWindowDays: 15 });
    const legacy = await createProduct({ seller, brand });
    const none = await createProduct({ seller, brand, returnWindowDays: 0 });
    const win = async (p) => (await request(app).get(`/api/products/${p._id}`)).body.data.returnWindowDays;
    expect(await win(own)).toBe(15);
    expect(await win(legacy)).toBe(9);
    expect(await win(none)).toBe(0);
  });
});

describe('product-wise SLA — bulk import', () => {
  const HEADERS = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug', 'Dispatch Days', 'Return Window Days'];
  const row = (o) => ({
    Title: 'Cotton rug large', 'Short Description': 'A soft handwoven rug for living rooms.', 'Long Description': 'Handwoven from cotton in a large size, machine washable and colour-fast.',
    Category: 'Automotive, Car & Accessories', Subcategory: '', SKU: 'B1', Price: 100, 'Compare At Price': 150, Cost: 0, Stock: 5, Weight: 0, 'Weight Unit': 'kg', 'Meta Title': '', 'Meta Description': '', 'URL Slug': '', 'Dispatch Days': '', 'Return Window Days': '', ...o,
  });
  const csv = (rows) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: HEADERS }), 'P');
    return XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
  };

  it('uses the row\'s values when given, the seller\'s agreement defaults when blank, and flags nonsense', async () => {
    const seller = await createSeller();
    await createBrand(seller._id);
    await SellerProfile.create({ user: seller._id, agreement: { sla: { dispatchTimeDays: 3, returnWindowDays: 12 } } });
    const res = await request(app).post('/api/products/upload').set(auth(tokenFor(seller))).attach('file', csv([
      row({ SKU: 'OWN1', 'URL Slug': 'own-1', 'Dispatch Days': 1, 'Return Window Days': 0 }),
      row({ SKU: 'DEF1', 'URL Slug': 'def-1' }),
      row({ SKU: 'BAD1', 'URL Slug': 'bad-1', 'Dispatch Days': 45 }),
    ]), { filename: 'p.csv', contentType: 'text/csv' });
    expect(res.status).toBe(200);
    expect(res.body.data.successful).toBe(2);
    expect(res.body.data.errors.map((e) => e.row)).toEqual([3]);
    expect(JSON.stringify(res.body.data.errors)).toMatch(/Dispatch Days must be a whole number from 0 to 30/);
    const own = await Product.findOne({ sku: 'OWN1' });
    const def = await Product.findOne({ sku: 'DEF1' });
    expect([own.dispatchTimeDays, own.returnWindowDays]).toEqual([1, 0]);
    expect([def.dispatchTimeDays, def.returnWindowDays]).toEqual([3, 12]);
  });
});

describe('seller free-delivery offer', () => {
  const { quoteShipping } = require('../utils/shippingPolicy');
  const offer = (min) => ({ enabled: true, minOrderAmount: min });

  it('charges the flat fee below the platform threshold and nothing above it', () => {
    expect(quoteShipping(300, [{ subtotal: 300 }])).toMatchObject({ cost: 50, amountToFree: 200 });
    expect(quoteShipping(500, [{ subtotal: 500 }]).cost).toBe(0);
  });

  it('lets a seller waive it from their own minimum, reaching it exactly counts', () => {
    expect(quoteShipping(250, [{ subtotal: 250, freeDelivery: offer(250) }])).toMatchObject({ cost: 0, sellerFree: true });
    expect(quoteShipping(200, [{ subtotal: 200, freeDelivery: offer(250) }])).toMatchObject({ cost: 50, amountToFree: 50 });
  });

  it('needs every seller in a multi-seller cart to offer it and be met', () => {
    const a = { subtotal: 150, freeDelivery: offer(100) };
    expect(quoteShipping(250, [a, { subtotal: 100 }]).cost).toBe(50);
    expect(quoteShipping(250, [a, { subtotal: 100, freeDelivery: offer(200) }]).amountToFree).toBe(100);
    expect(quoteShipping(250, [a, { subtotal: 100, freeDelivery: offer(100) }]).cost).toBe(0);
  });

  it('is applied to real orders and exposed to the cart', async () => {
    const customer = await createCustomer();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await SellerProfile.create({ user: seller._id, agreement: { sla: { freeDelivery: { enabled: true, minOrderAmount: 100 } } } });
    const product = await createProduct({ seller, brand, price: 120 });
    await addToCart(customer._id, product, 1);
    const quote = await request(app).get('/api/cart/shipping').set(auth(tokenFor(customer)));
    expect(quote.body.data).toMatchObject({ cost: 0, sellerFree: true });
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
    expect(order.shippingCost).toBe(0);
  });

  it('is saved from onboarding with validation', async () => {
    const seller = await createSeller();
    const put = (freeDelivery) => request(app).put('/api/seller/profile').set(auth(tokenFor(seller))).send({ agreement: { sla: { freeDelivery } } });
    expect((await put({ enabled: true, minOrderAmount: -5 })).status).toBe(400);
    const ok = await put({ enabled: true, minOrderAmount: 799 });
    expect(ok.status).toBe(200);
    expect((await SellerProfile.findOne({ user: seller._id })).agreement.sla.freeDelivery).toMatchObject({ enabled: true, minOrderAmount: 799 });
  });
});

describe('product page promises', () => {
  it('exposes dispatch time and the seller\'s free-delivery offer', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await SellerProfile.create({ user: seller._id, agreement: { sla: { dispatchTimeDays: 4, freeDelivery: { enabled: true, minOrderAmount: 800 } } } });
    const own = await createProduct({ seller, brand, dispatchTimeDays: 1 });
    const legacy = await createProduct({ seller, brand });
    const get = async (p) => (await request(app).get(`/api/products/${p._id}`)).body.data;
    expect(await get(own)).toMatchObject({ dispatchTimeDays: 1, sellerFreeDeliveryAbove: 800 });
    expect((await get(legacy)).dispatchTimeDays).toBe(4);
  });
});
