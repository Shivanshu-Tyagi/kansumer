const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const { createSeller, createAdmin, createCustomer, createBrand, createProduct, testShippingAddress, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const lines = (res) => res.text.replace(/^﻿/, '').trim().split('\r\n');

describe('CSV exports', () => {
  it('exports a seller only their own products, honours the status filter, and neutralises spreadsheet formulas', async () => {
    const a = await createSeller();
    const b = await createSeller();
    const brandA = await createBrand(a._id);
    const brandB = await createBrand(b._id);
    await createProduct({ seller: a, brand: brandA, title: '=HYPERLINK("http://evil","click")', sku: 'A-LIVE' });
    await createProduct({ seller: a, brand: brandA, title: 'Pending, with comma', sku: 'A-PEND', status: 'pending' });
    await createProduct({ seller: b, brand: brandB, title: 'Other seller', sku: 'B-1' });

    const res = await request(app).get('/api/products/export').set(auth(tokenFor(a)));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="products-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const rows = lines(res);
    expect(rows).toHaveLength(3); // header + 2 own products
    expect(res.text).not.toContain('B-1');
    expect(res.text).toContain(`"'=HYPERLINK(""http://evil"",""click"")"`); // prefixed + quoted, so it can't execute
    expect(res.text).toContain('"Pending, with comma"');
    expect(rows[0]).not.toContain('Seller email'); // seller doesn't need their own name

    const pending = await request(app).get('/api/products/export?status=pending').set(auth(tokenFor(a)));
    expect(lines(pending)).toHaveLength(2);
    expect(pending.text).toContain('Awaiting approval');
  });

  it('admin product export covers every seller and names them; customers and anonymous callers are refused', async () => {
    const s = await createSeller();
    const brand = await createBrand(s._id);
    await createProduct({ seller: s, brand, sku: 'ADM-1' });
    const admin = await createAdmin();
    const res = await request(app).get('/api/products/export').set(auth(tokenFor(admin, 'admin')));
    expect(res.status).toBe(200);
    expect(lines(res)[0]).toContain('Seller email');
    expect(res.text).toContain(s.email);

    const customer = await createCustomer();
    expect((await request(app).get('/api/products/export').set(auth(tokenFor(customer)))).status).toBeGreaterThanOrEqual(401);
    expect((await request(app).get('/api/products/export')).status).toBe(401);
  });

  it('inventory export is one row per variant (or product) and can be narrowed to low/out of stock', async () => {
    const s = await createSeller();
    const brand = await createBrand(s._id);
    await createProduct({ seller: s, brand, title: 'Plain', sku: 'INV-PLAIN', stock: 0 });
    await createProduct({
      seller: s, brand, title: 'Tee', sku: 'INV-TEE', price: 500, stock: 0, lowStockThreshold: 5, cost: 200,
      options: [{ name: 'Size', values: ['S', 'M'] }],
      variants: [
        { sku: 'INV-TEE-S', optionValues: { Size: 'S' }, price: 500, stock: 2 },
        { sku: 'INV-TEE-M', optionValues: { Size: 'M' }, price: 500, stock: 20 },
      ],
    });
    const t = tokenFor(s);
    const all = await request(app).get('/api/products/export/inventory').set(auth(t));
    expect(lines(all)).toHaveLength(4); // header + plain + 2 variants
    expect(all.text).toContain('INV-TEE-S,S,');
    expect(all.text).toMatch(/INV-TEE-S[^\r]*Low stock/);
    expect(all.text).toMatch(/INV-TEE-M[^\r]*In stock/);

    const low = await request(app).get('/api/products/export/inventory?stock=low').set(auth(t));
    expect(lines(low)).toHaveLength(3); // out-of-stock plain + low variant
    const out = await request(app).get('/api/products/export/inventory?stock=out').set(auth(t));
    expect(lines(out)).toHaveLength(2);
    expect(out.text).toContain('INV-PLAIN');
  });

  it('seller order export is scoped to the seller (one row per item), admin order export is admin-only', async () => {
    const s1 = await createSeller();
    const s2 = await createSeller();
    const customer = await createCustomer();
    const b1 = await createBrand(s1._id);
    const b2 = await createBrand(s2._id);
    const p1 = await createProduct({ seller: s1, brand: b1, title: 'Seller1 item', sku: 'O-1' });
    const p2 = await createProduct({ seller: s2, brand: b2, title: 'Seller2 item', sku: 'O-2' });
    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-EXPORT-1', totalAmount: 1000, finalAmount: 1000, shippingAddress: testShippingAddress(),
      items: [
        { productId: p1._id, title: 'Seller1 item', quantity: 2, price: 300, total: 600 },
        { productId: p2._id, title: 'Seller2 item', quantity: 1, price: 400, total: 400 },
      ],
    });
    const mk = (seller, p, qty, price) => SellerOrder.create({
      order: order._id, seller: seller._id, subtotal: qty * price, payableAmount: qty * price,
      items: [{ productId: p._id, productTitle: p.title, sku: p.sku, quantity: qty, price, total: qty * price }],
    });
    await mk(s1, p1, 2, 300);
    await mk(s2, p2, 1, 400);

    const res = await request(app).get('/api/seller-orders/export').set(auth(tokenFor(s1)));
    expect(res.status).toBe(200);
    const rows = lines(res);
    expect(rows).toHaveLength(2);
    expect(res.text).toContain('ORD-EXPORT-1');
    expect(res.text).toContain('Seller1 item');
    expect(res.text).not.toContain('Seller2 item');
    expect((await request(app).get('/api/seller-orders/export?status=delivered').set(auth(tokenFor(s1)))).text.trim().split('\r\n')).toHaveLength(1);

    const admin = await createAdmin();
    const adminRes = await request(app).get('/api/orders/export').set(auth(tokenFor(admin, 'admin')));
    expect(adminRes.status).toBe(200);
    expect(lines(adminRes)).toHaveLength(2);
    expect(adminRes.text).toContain('ORD-EXPORT-1');
    expect((await request(app).get('/api/orders/export').set(auth(tokenFor(s1)))).status).toBeGreaterThanOrEqual(403);
  });
});
