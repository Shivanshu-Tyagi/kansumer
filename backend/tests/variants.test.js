const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const Product = require('../models/Product');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const Cart = require('../models/Cart');
const cartService = require('../services/cartService');
const orderService = require('../services/orderService');
const {
  createCustomer, createSeller, createBrand, createProduct, testShippingAddress, tokenFor,
} = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const tee = (seller, brand, overrides = {}) =>
  createProduct({
    seller, brand, title: 'Tee', price: 999, stock: 0,
    options: [{ name: 'Size', values: ['S', 'M', 'L'] }],
    variants: [
      { sku: 'TEE-S', optionValues: { Size: 'S' }, price: 499, stock: 3 },
      { sku: 'TEE-M', optionValues: { Size: 'M' }, price: 599, stock: 1 },
      { sku: 'TEE-L', optionValues: { Size: 'L' }, price: 699, stock: 5 },
    ],
    ...overrides,
  });

const setup = async () => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  const product = await tee(seller, brand);
  return { seller, brand, product, variant: (size) => product.variants.find((v) => v.optionValues.get('Size') === size) };
};

describe('variant products — model', () => {
  it('derives price (lowest variant) and stock (sum) from the variants', async () => {
    const { product } = await setup();
    expect(product.price).toBe(499);
    expect(product.stock).toBe(9);
  });

  it('rejects an option value that was not declared, and duplicate combinations', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await expect(tee(seller, brand, {
      variants: [{ sku: 'X-XL', optionValues: { Size: 'XL' }, price: 1, stock: 1 }],
    })).rejects.toThrow(/valid "Size" value/);
    await expect(tee(seller, brand, {
      variants: [
        { sku: 'A-1', optionValues: { Size: 'S' }, price: 1, stock: 1 },
        { sku: 'A-2', optionValues: { Size: 'S' }, price: 1, stock: 1 },
      ],
    })).rejects.toThrow(/Duplicate variant/);
  });
});

describe('variant products — cart', () => {
  it('requires a variant, keeps lines per variant, and checks stock per variant', async () => {
    const { product, variant } = await setup();
    const customer = await createCustomer();

    await expect(cartService.addToCart(customer._id, product._id, 1)).rejects.toThrow(/choose an option/);

    await cartService.addToCart(customer._id, product._id, 2, variant('S')._id);
    await cartService.addToCart(customer._id, product._id, 1, variant('S')._id); // same variant -> same line
    await cartService.addToCart(customer._id, product._id, 1, variant('M')._id);
    const cart = await Cart.findOne({ userId: customer._id });
    expect(cart.items).toHaveLength(2);
    expect(cart.items.find((i) => i.sku === 'TEE-S').quantity).toBe(3);
    expect(cart.items.find((i) => i.sku === 'TEE-M').price).toBe(599);
    expect(cart.totalAmount).toBe(3 * 499 + 599);

    // M only has 1 in stock
    await expect(cartService.addToCart(customer._id, product._id, 1, variant('M')._id)).rejects.toThrow(/Insufficient stock/);
  });

  it('refuses a variantId on a plain product', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const plain = await createProduct({ seller, brand });
    const customer = await createCustomer();
    await expect(cartService.addToCart(customer._id, plain._id, 1, '6aa78777286e6f3c70e02a41')).rejects.toThrow(/no variants/);
  });
});

describe('variant products — checkout, cancel, concurrency', () => {
  it('decrements the variant and the product total, and snapshots the variant on the order', async () => {
    const { product, variant } = await setup();
    const customer = await createCustomer();
    await cartService.addToCart(customer._id, product._id, 2, variant('S')._id);

    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });

    const fresh = await Product.findById(product._id);
    expect(fresh.variants.find((v) => v.sku === 'TEE-S').stock).toBe(1);
    expect(fresh.variants.find((v) => v.sku === 'TEE-M').stock).toBe(1); // untouched
    expect(fresh.stock).toBe(7);

    const saved = await Order.findById(order._id);
    expect(saved.items[0].variantLabel).toBe('S');
    expect(saved.items[0].sku).toBe('TEE-S');
    const so = await SellerOrder.findOne({ order: order._id });
    expect(so.items[0].variantLabel).toBe('S');
  });

  it("rejects when that variant is out of stock even though the product total isn't", async () => {
    const { product, variant } = await setup();
    const customer = await createCustomer();
    await cartService.addToCart(customer._id, product._id, 1, variant('M')._id);
    // someone else takes the last M first
    await Product.updateOne({ _id: product._id, 'variants.sku': 'TEE-M' }, { $set: { 'variants.$.stock': 0 } });
    await expect(orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() }))
      .rejects.toThrow(/Insufficient stock for Tee \(M\)/);
  });

  it('lets exactly one of two simultaneous buyers win the last unit of a variant', async () => {
    const { product, variant } = await setup();
    const a = await createCustomer();
    const b = await createCustomer();
    await cartService.addToCart(a._id, product._id, 1, variant('M')._id);
    await cartService.addToCart(b._id, product._id, 1, variant('M')._id);

    const results = await Promise.allSettled([
      orderService.createOrder(a._id, { shippingAddress: testShippingAddress() }),
      orderService.createOrder(b._id, { shippingAddress: testShippingAddress() }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const fresh = await Product.findById(product._id);
    expect(fresh.variants.find((v) => v.sku === 'TEE-M').stock).toBe(0);
    expect(fresh.stock).toBe(8);
  });

  it('restores the variant and the product total when the customer cancels', async () => {
    const { product, variant } = await setup();
    const customer = await createCustomer();
    await cartService.addToCart(customer._id, product._id, 2, variant('L')._id);
    const order = await orderService.createOrder(customer._id, { shippingAddress: testShippingAddress() });
    await orderService.cancelOrder(order._id, customer._id);

    const fresh = await Product.findById(product._id);
    expect(fresh.variants.find((v) => v.sku === 'TEE-L').stock).toBe(5);
    expect(fresh.stock).toBe(9);
  });
});

describe('variant products — inventory helper (shared by cancel, seller-cancel and return-refund)', () => {
  it('restockItems puts units back on the right variant and the product total; plain products still work', async () => {
    const { product, variant, seller, brand } = await setup();
    const inventory = require('../services/inventoryService');

    await inventory.restockItems([{ productId: product._id, variantId: variant('M')._id, quantity: 4 }]);
    const fresh = await Product.findById(product._id);
    expect(fresh.variants.find((v) => v.sku === 'TEE-M').stock).toBe(5);
    expect(fresh.variants.find((v) => v.sku === 'TEE-S').stock).toBe(3);
    expect(fresh.stock).toBe(13);

    const plain = await createProduct({ seller, brand, stock: 2 });
    await inventory.restockItems([{ productId: plain._id, quantity: 3 }]);
    expect((await Product.findById(plain._id)).stock).toBe(5);
  });

  it('claimStock never lets a variant go negative and refuses a plain-product claim on a variant product', async () => {
    const { product, variant } = await setup();
    const inventory = require('../services/inventoryService');
    expect(await inventory.claimStock({ productId: product._id, variantId: variant('M')._id, quantity: 2 })).toBeNull();
    expect(await inventory.claimStock({ productId: product._id, quantity: 1 })).toBeNull(); // no variantId on a variant product
    expect((await Product.findById(product._id)).stock).toBe(9);
  });
});

describe('variant products — public API', () => {
  it('returns each variant with its option values from BOTH the detail and the list endpoint', async () => {
    const { product } = await setup();
    const detail = await request(app).get(`/api/products/${product._id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.options).toEqual([{ name: 'Size', values: ['S', 'M', 'L'] }]);
    expect(detail.body.data.variants.map((v) => v.optionValues.Size)).toEqual(['S', 'M', 'L']);

    const list = await request(app).get('/api/products');
    const listed = (list.body.products || list.body.data.products).find((p) => String(p._id) === String(product._id));
    expect(listed.variants[0].optionValues.Size).toBe('S');
  });
});

describe('variant products — seller API', () => {
  it('creates a variant product, and rejects a variant SKU another product already uses', async () => {
    const seller = await createSeller();
    await createBrand(seller._id);
    const token = tokenFor(seller);
    const body = (sku, vsku, title = 'Hoodie') => ({
      title, shortDescription: 'A sturdy everyday item for daily use.', longDescription: 'A sturdy everyday item made from quality materials, with clear sizing and care details for buyers.', compareAtPrice: 1500, images: ['product-test.jpg'], dispatchTimeDays: 2, returnWindowDays: 7, category: 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes',
      sku, price: 1000, stock: 0,
      options: [{ name: 'Size', values: ['S', 'M'] }],
      variants: [
        { sku: `${vsku}-S`, optionValues: { Size: 'S' }, price: 1000, stock: 4 },
        { sku: `${vsku}-M`, optionValues: { Size: 'M' }, price: 1100, stock: 2 },
      ],
    });
    const ok = await request(app).post('/api/products').set('Authorization', `Bearer ${token}`).send(body('HOOD-1', 'HOOD1'));
    expect(ok.status).toBe(201);
    expect(ok.body.data.stock).toBe(6);
    expect(ok.body.data.price).toBe(1000);

    const clash = await request(app).post('/api/products').set('Authorization', `Bearer ${token}`).send(body('HOOD-2', 'HOOD1', 'Hoodie Two'));
    expect(clash.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(clash.body)).toMatch(/variant SKUs is already used/);
  });
});
