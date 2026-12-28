const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');
const ReturnCase = require('../models/ReturnCase');
const Complaint = require('../models/Complaint');
const { createSeller, createAdmin, createCustomer, createBrand, createProduct, testShippingAddress, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('screen stats', () => {
  it('seller order + inventory stats are exact, counted across everything, and scoped to the caller', async () => {
    const a = await createSeller();
    const b = await createSeller();
    const customer = await createCustomer();
    const brandA = await createBrand(a._id);
    const brandB = await createBrand(b._id);
    const pa = await createProduct({ seller: a, brand: brandA, price: 100, stock: 5, lowStockThreshold: 10 }); // low
    await createProduct({ seller: a, brand: brandA, price: 50, stock: 0 }); // out
    await createProduct({ seller: a, brand: brandA, price: 10, stock: 40 }); // fine
    const pb = await createProduct({ seller: b, brand: brandB, stock: 999 });

    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-STAT-1', totalAmount: 1, finalAmount: 1, shippingAddress: testShippingAddress(),
      items: [{ productId: pa._id, quantity: 1, price: 1, total: 1 }],
    });
    // 24 sub-orders for seller A — well past the 20-row page the screens load
    const mk = (seller, p, status, extra = {}) => SellerOrder.create({
      order: order._id, seller: seller._id, subtotal: 1, payableAmount: 1, status,
      items: [{ productId: p._id, productTitle: 'x', quantity: 1, price: 1, total: 1 }], ...extra,
    });
    for (let i = 0; i < 12; i += 1) await mk(a, pa, 'pending');
    await mk(a, pa, 'pending', { dispatchDeadline: new Date(Date.now() - 3600 * 1000) }); // overdue
    for (let i = 0; i < 5; i += 1) await mk(a, pa, 'processing');
    for (let i = 0; i < 4; i += 1) await mk(a, pa, 'in_transit');
    await mk(a, pa, 'delivered');
    await mk(a, pa, 'delivered');
    await mk(b, pb, 'pending');

    const orders = (await request(app).get('/api/stats/seller/orders').set(auth(tokenFor(a)))).body.data;
    expect(orders).toMatchObject({ total: 24, toAccept: 13, toShip: 5, inTransit: 4, delivered: 2, overdueDispatch: 1, overdueToAccept: 1, overdueToShip: 0 });

    const inv = (await request(app).get('/api/stats/seller/inventory').set(auth(tokenFor(a)))).body.data;
    expect(inv).toEqual({ products: 3, units: 45, stockValue: 5 * 100 + 40 * 10, lowStock: 1, outOfStock: 1 });

    // other seller sees only their own, customers/anon are refused, unknown screens 404
    expect((await request(app).get('/api/stats/seller/orders').set(auth(tokenFor(b)))).body.data.total).toBe(1);
    expect((await request(app).get('/api/stats/seller/orders').set(auth(tokenFor(customer)))).status).toBeGreaterThanOrEqual(401);
    expect((await request(app).get('/api/stats/seller/orders')).status).toBe(401);
    expect((await request(app).get('/api/stats/seller/nope').set(auth(tokenFor(a)))).status).toBe(404);
    expect((await request(app).get('/api/stats/seller/__proto__').set(auth(tokenFor(a)))).status).toBe(404);
  });

  it('returns / complaints stats apply the SLA windows; admin stats cover the whole platform and are admin-only', async () => {
    const s = await createSeller();
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    const p = await createProduct({ seller: s, brand });
    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-STAT-2', totalAmount: 1, finalAmount: 1, shippingAddress: testShippingAddress(),
      items: [{ productId: p._id, quantity: 1, price: 1, total: 1 }],
    });
    const so = await SellerOrder.create({
      order: order._id, seller: s._id, subtotal: 1, payableAmount: 1, status: 'delivered',
      items: [{ productId: p._id, productTitle: 'x', quantity: 1, price: 1, total: 1 }],
    });
    const ref = { order: order._id, sellerOrder: so._id, customer: customer._id, seller: s._id };
    const old = new Date(Date.now() - 24 * 30 * 3600 * 1000);
    await ReturnCase.create({ ...ref, reason: 'fresh', status: 'requested' });
    const stale = await ReturnCase.create({ ...ref, reason: 'stale', status: 'requested' });
    await ReturnCase.collection.updateOne({ _id: stale._id }, { $set: { createdAt: old } });
    await ReturnCase.create({ ...ref, reason: 'inbound', status: 'in_transit' });
    await ReturnCase.create({ ...ref, reason: 'recv', status: 'received' });
    await ReturnCase.create({ ...ref, reason: 'done', status: 'refunded', refundAmount: 250.5 });
    await Complaint.create({ ...ref, description: 'fresh', status: 'open' });
    const oldC = await Complaint.create({ ...ref, description: 'old', status: 'open' });
    await Complaint.collection.updateOne({ _id: oldC._id }, { $set: { createdAt: old } });
    await Complaint.create({ ...ref, description: 'esc', status: 'escalated' });
    await Complaint.create({ ...ref, description: 'ok', status: 'resolved' });

    const st = tokenFor(s);
    const r = (await request(app).get('/api/stats/seller/returns').set(auth(st))).body.data;
    expect(r).toMatchObject({ total: 5, awaitingDecision: 2, overdue: 1, inProgress: 1, awaitingRefund: 1, refunded: 1, refundedAmount: 250.5 });
    const c = (await request(app).get('/api/stats/seller/complaints').set(auth(st))).body.data;
    expect(c).toMatchObject({ total: 4, open: 2, escalated: 1, overdue: 1, resolved: 1 });

    const at = tokenFor(await createAdmin(), 'admin');
    const ar = (await request(app).get('/api/stats/admin/returns').set(auth(at))).body.data;
    expect(ar.awaitingDecision).toBe(2);
    const orders = (await request(app).get('/api/stats/admin/orders').set(auth(at))).body.data;
    expect(orders).toMatchObject({ total: 1, delivered: 1, toDispatch: 0 });
    for (const screen of ['users', 'brands', 'brand-leads', 'collections', 'coupons', 'reviews', 'complaints']) {
      const res = await request(app).get(`/api/stats/admin/${screen}`).set(auth(at));
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(expect.objectContaining({ total: expect.any(Number) }));
    }
    expect((await request(app).get('/api/stats/admin/users').set(auth(st))).status).toBeGreaterThanOrEqual(403);
  });
});

describe('one definition of revenue', () => {
  const setup = async () => {
    const s = await createSeller();
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    const p = await createProduct({ seller: s, brand, title: 'Report Tee' });
    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-REV-1', totalAmount: 1, finalAmount: 99999, shippingAddress: testShippingAddress(),
      items: [{ productId: p._id, quantity: 1, price: 1, total: 1 }],
    });
    const mk = (status, subtotal, qty, createdAt) => SellerOrder.create({
      order: order._id, seller: s._id, subtotal, payableAmount: subtotal, status,
      items: [{ productId: p._id, productTitle: 'Report Tee', quantity: qty, price: subtotal / qty, total: subtotal }], ...(createdAt ? { createdAt } : {}),
    });
    return { s, mk };
  };

  it('admin sales report counts only revenue sub-orders and keeps different years apart; product report is no longer empty', async () => {
    const { mk } = await setup();
    const lastYear = new Date(Date.UTC(new Date().getUTCFullYear() - 1, 5, 15));
    await mk('delivered', 1000, 2);
    await mk('pending', 500, 1);
    await mk('cancelled', 7000, 1); // must not count
    await mk('returned', 8000, 1); // must not count
    const old = await mk('delivered', 300, 1);
    await SellerOrder.collection.updateOne({ _id: old._id }, { $set: { createdAt: lastYear } });

    const at = tokenFor(await createAdmin(), 'admin');
    const sales = (await request(app).get('/api/reports/sales').set(auth(at))).body.data;
    expect(sales).toHaveLength(2); // same calendar month, different years → two bars
    expect(sales.reduce((n, r) => n + r.revenue, 0)).toBe(1800);
    expect(sales.every((r) => /^[A-Z][a-z]{2} \d{4}$/.test(r.month))).toBe(true);

    const products = (await request(app).get('/api/reports/products').set(auth(at))).body.data;
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ product: 'Report Tee', sold: 4, revenue: 1800 });
  });

  it('seller sales summary matches the dashboard exclusions, and the admin dashboard uses the Orders-screen meaning of "awaiting dispatch"', async () => {
    const { s, mk } = await setup();
    await mk('delivered', 1000, 2);
    await mk('pending', 500, 1);
    await mk('processing', 100, 1);
    await mk('cancelled', 7000, 1);

    const st = tokenFor(s);
    const sales = (await request(app).get('/api/stats/seller/sales').set(auth(st))).body.data;
    expect(sales).toEqual({ grossSales: 1600, unitsSold: 4, totalOrders: 4, avgOrderValue: Math.round((1600 / 3) * 100) / 100 });
    const dash = (await request(app).get('/api/seller/stats').set(auth(st))).body.data;
    expect(dash.totalRevenue).toBe(1600); // cancelled excluded

    const at = tokenFor(await createAdmin(), 'admin');
    const adminDash = (await request(app).get('/api/stats').set(auth(at))).body.data;
    const orders = (await request(app).get('/api/stats/admin/orders').set(auth(at))).body.data;
    expect(adminDash.pendingOrders).toBe(orders.toDispatch);
    expect(adminDash.completedOrders).toBe(orders.delivered);
    expect(adminDash.deliveredSubOrders).toBe(1);
  });
});

describe('per-product return stats on the seller product list', () => {
  it('counts non-rejected returns containing each product, open ones, and the rate against units sold', async () => {
    const s = await createSeller();
    const other = await createSeller();
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    const hot = await createProduct({ seller: s, brand, title: 'Often returned' });
    const calm = await createProduct({ seller: s, brand, title: 'Never returned' });
    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-RET-1', totalAmount: 1, finalAmount: 1, shippingAddress: testShippingAddress(),
      items: [{ productId: hot._id, quantity: 1, price: 1, total: 1 }],
    });
    const line = (p, q) => ({ productId: p._id, productTitle: p.title, quantity: q, price: 10, total: 10 * q });
    const mkSo = (status, items) => SellerOrder.create({
      order: order._id, seller: s._id, subtotal: 1, payableAmount: 1, status, items,
    });
    const delivered = await mkSo('delivered', [line(hot, 4), line(calm, 5)]); // 4 hot + 5 calm sold
    const returnedSo = await mkSo('returned', [line(hot, 1)]); // 1 hot sold-then-returned
    const pendingSo = await mkSo('pending', [line(hot, 50)]); // not delivered: must not count as sold
    const ref = (so) => ({ order: order._id, sellerOrder: so._id, customer: customer._id, seller: s._id });
    await ReturnCase.create({ ...ref(returnedSo), reason: 'done', status: 'refunded' });
    await ReturnCase.create({ ...ref(delivered), reason: 'open', status: 'requested' });
    await ReturnCase.create({ ...ref(pendingSo), reason: 'no', status: 'rejected' }); // rejected → ignored

    const res = await request(app).get('/api/products?isActive=all').set(auth(tokenFor(s)));
    const byTitle = Object.fromEntries(res.body.products.map((p) => [p.title, p.returnStats]));
    // hot: return 1 (refunded, 1 unit) + return 2 (open, covers the delivered order: 4 units) → 2 returns, 5 units, sold 4+1=5
    expect(byTitle['Often returned']).toEqual({ returns: 2, open: 1, unitsReturned: 5, unitsSold: 5, rate: 100 });
    // calm shares the delivered sub-order that has an open return
    expect(byTitle['Never returned']).toMatchObject({ returns: 1, open: 1, unitsSold: 5 });

    // other sellers' lists carry no stats of ours; the public list has no returnStats at all
    const pub = await request(app).get('/api/products');
    expect(pub.body.products.every((p) => p.returnStats === undefined)).toBe(true);
    expect(other).toBeTruthy();
  });
});

describe('stock filter on the product list (Inventory screen)', () => {
  it('narrows to out-of-stock / low-stock with the same buckets as the stat tiles', async () => {
    const s = await createSeller();
    const brand = await createBrand(s._id);
    await createProduct({ seller: s, brand, title: 'Gone', stock: 0 });
    await createProduct({ seller: s, brand, title: 'Running low', stock: 3, lowStockThreshold: 5 });
    await createProduct({ seller: s, brand, title: 'Edge of threshold', stock: 5, lowStockThreshold: 5 });
    await createProduct({ seller: s, brand, title: 'Plenty', stock: 50 });
    const t = tokenFor(s);
    const titles = async (q) => (await request(app).get(`/api/products?isActive=all&${q}`).set(auth(t))).body.products.map((p) => p.title).sort();
    expect(await titles('stock=out')).toEqual(['Gone']);
    expect(await titles('stock=low')).toEqual(['Edge of threshold', 'Running low']);
    expect(await titles('')).toHaveLength(4);
    const tiles = (await request(app).get('/api/stats/seller/inventory').set(auth(t))).body.data;
    expect([tiles.lowStock, tiles.outOfStock]).toEqual([2, 1]); // tiles and filter agree
    // combines with search
    expect(await titles('stock=low&search=Running')).toEqual(['Running low']);
  });
});

describe('seller orders list: status groups and search', () => {
  it('filters by one status or a comma group, searches order number / customer name, ignores junk, stays scoped to the seller', async () => {
    const s = await createSeller();
    const other = await createSeller();
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    const p = await createProduct({ seller: s, brand });
    const mkOrder = (num, name) => Order.create({
      userId: customer._id, orderNumber: num, totalAmount: 1, finalAmount: 1, shippingAddress: { ...testShippingAddress(), name },
      items: [{ productId: p._id, quantity: 1, price: 1, total: 1 }],
    });
    const mkSo = (order, seller, status) => SellerOrder.create({
      order: order._id, seller: seller._id, subtotal: 1, payableAmount: 1, status,
      items: [{ productId: p._id, productTitle: 'x', quantity: 1, price: 1, total: 1 }],
    });
    await mkSo(await mkOrder('ORD-A100', 'Asha Rao'), s, 'pending');
    await mkSo(await mkOrder('ORD-B200', 'Bilal Khan'), s, 'shipped');
    await mkSo(await mkOrder('ORD-C300', 'Chitra Nair'), s, 'out_for_delivery');
    await mkSo(await mkOrder('ORD-D400', 'Deepa Iyer'), s, 'delivered');
    await mkSo(await mkOrder('ORD-E500', 'Asha Rao'), other, 'pending'); // someone else's

    const t = tokenFor(s);
    const nums = async (q) => (await request(app).get(`/api/seller-orders?${q}`).set(auth(t))).body.sellerOrders.map((o) => o.order.orderNumber).sort();
    expect(await nums('')).toEqual(['ORD-A100', 'ORD-B200', 'ORD-C300', 'ORD-D400']);
    expect(await nums('status=pending')).toEqual(['ORD-A100']);
    expect(await nums('status=shipped,in_transit,out_for_delivery')).toEqual(['ORD-B200', 'ORD-C300']);
    expect(await nums('status=bogus,delivered')).toEqual(['ORD-D400']); // junk dropped, rest honoured
    expect(await nums('status=%24ne')).toHaveLength(4); // nothing valid → no status filter, never a raw operator
    expect(await nums('search=b200')).toEqual(['ORD-B200']);
    expect(await nums('search=asha')).toEqual(['ORD-A100']); // the other seller's Asha order is not ours
    expect(await nums('search=asha&status=delivered')).toEqual([]);
    expect(await nums('search=(')).toEqual([]); // regex metacharacters are escaped, not an error
    const exp = await request(app).get('/api/seller-orders/export?status=shipped,out_for_delivery').set(auth(t));
    expect(exp.text).toContain('ORD-B200');
    expect(exp.text).not.toContain('ORD-D400');
  });
});

describe('seller orders list: column sorting', () => {
  it('sorts the whole result set (not just a page) by date, amount, order number, customer, items and status workflow', async () => {
    const s = await createSeller();
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    const p = await createProduct({ seller: s, brand });
    const mk = async (num, name, status, qty, payable, daysAgo) => {
      const order = await Order.create({
        userId: customer._id, orderNumber: num, totalAmount: 1, finalAmount: 1, shippingAddress: { ...testShippingAddress(), name },
        items: [{ productId: p._id, quantity: qty, price: 1, total: qty }],
      });
      const so = await SellerOrder.create({
        order: order._id, seller: s._id, subtotal: payable, payableAmount: payable, status,
        items: [{ productId: p._id, productTitle: 'x', quantity: qty, price: 1, total: qty }],
      });
      await SellerOrder.collection.updateOne({ _id: so._id }, { $set: { createdAt: new Date(Date.now() - daysAgo * 86400e3) } });
    };
    await mk('ORD-3', 'charlie', 'delivered', 2, 300, 1);
    await mk('ORD-1', 'Alice', 'pending', 5, 100, 3);
    await mk('ORD-2', 'bob', 'shipped', 1, 200, 2);
    await mk('ORD-4', 'Dan', 'cancelled', 3, 50, 4);

    const t = tokenFor(s);
    const nums = async (q) => (await request(app).get(`/api/seller-orders?${q}`).set(auth(t))).body.sellerOrders.map((o) => o.order.orderNumber);
    expect(await nums('')).toEqual(['ORD-3', 'ORD-2', 'ORD-1', 'ORD-4']); // default: newest first
    expect(await nums('sortBy=createdAt&sortOrder=asc')).toEqual(['ORD-4', 'ORD-1', 'ORD-2', 'ORD-3']);
    expect(await nums('sortBy=payableAmount&sortOrder=desc')).toEqual(['ORD-3', 'ORD-2', 'ORD-1', 'ORD-4']);
    expect(await nums('sortBy=payableAmount&sortOrder=asc')).toEqual(['ORD-4', 'ORD-1', 'ORD-2', 'ORD-3']);
    expect(await nums('sortBy=orderNumber&sortOrder=asc')).toEqual(['ORD-1', 'ORD-2', 'ORD-3', 'ORD-4']);
    expect(await nums('sortBy=customer&sortOrder=asc')).toEqual(['ORD-1', 'ORD-2', 'ORD-3', 'ORD-4']); // alice, bob, charlie, dan — case-insensitive
    expect(await nums('sortBy=items&sortOrder=desc')).toEqual(['ORD-1', 'ORD-4', 'ORD-3', 'ORD-2']); // 5,3,2,1 units
    expect(await nums('sortBy=status&sortOrder=asc')).toEqual(['ORD-1', 'ORD-2', 'ORD-3', 'ORD-4']); // pending → shipped → delivered → cancelled
    expect(await nums('sortBy=status&sortOrder=desc')).toEqual(['ORD-4', 'ORD-3', 'ORD-2', 'ORD-1']);

    // sorting is global: page 2 continues the sorted sequence rather than re-sorting its own rows
    expect(await nums('sortBy=customer&sortOrder=asc&limit=2&page=1')).toEqual(['ORD-1', 'ORD-2']);
    expect(await nums('sortBy=customer&sortOrder=asc&limit=2&page=2')).toEqual(['ORD-3', 'ORD-4']);
    // combines with the status filter; junk sort keys fall back to newest first
    expect(await nums('sortBy=customer&sortOrder=desc&status=pending,shipped')).toEqual(['ORD-2', 'ORD-1']);
    expect(await nums('sortBy=%24where&sortOrder=asc')).toEqual(['ORD-4', 'ORD-1', 'ORD-2', 'ORD-3']);
  });
});

describe('admin dashboard attention list', () => {
  it('counts everything an admin can act on, using the same definitions as each screen', async () => {
    const s = await createSeller(); // sellerStatus defaults to pending in the model? make it explicit below
    const customer = await createCustomer();
    const brand = await createBrand(s._id);
    await createProduct({ seller: s, brand, status: 'pending' });
    await createProduct({ seller: s, brand, status: 'pending' });
    await createProduct({ seller: s, brand, status: 'approved' });
    const order = await Order.create({
      userId: customer._id, orderNumber: 'ORD-ATT-1', totalAmount: 1, finalAmount: 1, shippingAddress: testShippingAddress(),
      items: [{ productId: (await createProduct({ seller: s, brand })) ._id, quantity: 1, price: 1, total: 1 }],
    });
    const so = await SellerOrder.create({
      order: order._id, seller: s._id, subtotal: 1, payableAmount: 1, status: 'processing',
      items: [{ productId: order.items[0].productId, productTitle: 'x', quantity: 1, price: 1, total: 1 }],
    });
    const ref = { order: order._id, sellerOrder: so._id, customer: customer._id, seller: s._id };
    await ReturnCase.create({ ...ref, reason: 'r', status: 'received' });
    await Complaint.create({ ...ref, description: 'e', status: 'escalated' });

    const at = tokenFor(await createAdmin(), 'admin');
    const res = await request(app).get('/api/stats/admin/attention').set(auth(at));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ productsPending: 2, returnsAwaitingRefund: 1, complaintsEscalated: 1, ordersToDispatch: 1 });
    expect(Object.values(res.body.data).every((n) => typeof n === 'number')).toBe(true);
    // seller account is not allowed to read admin figures
    expect((await request(app).get('/api/stats/admin/attention').set(auth(tokenFor(s)))).status).toBeGreaterThanOrEqual(403);
  });
});
