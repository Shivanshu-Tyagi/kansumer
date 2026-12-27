const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const { createSeller, createAdmin, createBrand, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const body = (over = {}) => ({
  title: 'Approval Tee', shortDescription: 'A sturdy everyday item for daily use.', longDescription: 'A sturdy everyday item made from quality materials, with clear sizing and care details for buyers.',
  category: 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes', sku: 'APPR-1', slug: 'approval-tee', price: 500, compareAtPrice: 700, images: ['product-test.jpg'], dispatchTimeDays: 2, returnWindowDays: 7, stock: 5,
  ...over,
});

const setup = async () => {
  const seller = await createSeller();
  await createBrand(seller._id);
  const admin = await createAdmin();
  return { seller, st: tokenFor(seller), at: tokenFor(admin, 'admin') };
};
const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('product approval workflow', () => {
  it('seller listing starts pending (a seller-sent status is rejected outright) and is hidden from the storefront', async () => {
    const { st } = await setup();
    expect((await request(app).post('/api/products').set(auth(st)).send(body({ status: 'approved' }))).status).toBe(400);
    const res = await request(app).post('/api/products').set(auth(st)).send(body());
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    const id = res.body.data._id;

    const list = await request(app).get('/api/products');
    expect(list.body.products.map((p) => p._id)).not.toContain(id);
    expect((await request(app).get(`/api/products/${id}`)).status).toBe(404);
    expect((await request(app).get('/api/products/slug/approval-tee')).status).toBe(404);
    // the owner can still open it
    expect((await request(app).get(`/api/products/${id}`).set(auth(st))).status).toBe(200);
  });

  it('admin approve publishes it; reject/block need a reason, hide it, and the seller sees the reason', async () => {
    const { st, at } = await setup();
    const id = (await request(app).post('/api/products').set(auth(st)).send(body())).body.data._id;
    const patch = (status, reason) => request(app).patch(`/api/products/${id}/status`).set(auth(at)).send({ status, reason });

    expect((await patch('rejected')).status).toBe(400);
    expect((await patch('blocked', '  ')).status).toBe(400);

    expect((await patch('approved')).status).toBe(200);
    expect((await request(app).get(`/api/products/${id}`)).status).toBe(200);

    const blocked = await patch('blocked', 'Counterfeit listing');
    expect(blocked.body.data.status).toBe('blocked');
    expect((await request(app).get(`/api/products/${id}`)).status).toBe(404);

    const mine = await request(app).get('/api/products').set(auth(st));
    const row = mine.body.products.find((p) => p._id === id);
    expect(row.status).toBe('blocked');
    expect(row.rejectionReason).toBe('Counterfeit listing');

    const approved = await patch('approved');
    expect(approved.body.data.rejectionReason).toBeUndefined();
  });

  it('seller cannot self-approve; editing a rejected product resubmits it, editing a blocked one does not', async () => {
    const { st, at } = await setup();
    const id = (await request(app).post('/api/products').set(auth(st)).send(body())).body.data._id;
    const put = (data) => request(app).put(`/api/products/${id}`).set(auth(st)).send(data);
    const patch = (status, reason) => request(app).patch(`/api/products/${id}/status`).set(auth(at)).send({ status, reason });

    expect((await put({ status: 'approved' })).status).toBe(400);

    await patch('rejected', 'Images are unclear');
    const resub = await put({ shortDescription: 'A better summary that explains the product.' });
    expect(resub.body.data.status).toBe('pending');
    expect(resub.body.data.rejectionReason).toBeUndefined();

    await patch('blocked', 'Policy violation');
    const stillBlocked = await put({ shortDescription: 'Another attempt at a longer summary text.' });
    expect(stillBlocked.body.data.status).toBe('blocked');
    expect(stillBlocked.body.data.rejectionReason).toBe('Policy violation');
  });
});

describe('review queue listing', () => {
  it('filters by status, returns per-status counts (seller-scoped vs admin-wide) and shows the submitting seller to admin', async () => {
    const { st, at } = await setup();
    const other = await createSeller();
    await createBrand(other._id);
    const ot = tokenFor(other);
    const mk = async (token, sku, slug) => (await request(app).post('/api/products').set(auth(token)).send(body({ sku, slug, title: slug }))).body.data._id;
    const a = await mk(st, 'Q-1', 'q-one');
    await mk(st, 'Q-2', 'q-two');
    await mk(ot, 'Q-3', 'q-three');
    await request(app).patch(`/api/products/${a}/status`).set(auth(at)).send({ status: 'approved' });

    const adminPending = await request(app).get('/api/products?status=pending&isActive=all').set(auth(at));
    expect(adminPending.body.products).toHaveLength(2);
    expect(adminPending.body.products[0].seller.email).toBeDefined();

    const adminCounts = (await request(app).get('/api/products/moderation-counts').set(auth(at))).body.data;
    expect(adminCounts).toMatchObject({ pending: 2, approved: 1, rejected: 0, blocked: 0, total: 3 });
    const sellerCounts = (await request(app).get('/api/products/moderation-counts').set(auth(st))).body.data;
    expect(sellerCounts).toMatchObject({ pending: 1, approved: 1, total: 2 });

    // public callers can't use the status filter to see unapproved products
    const pub = await request(app).get('/api/products?status=pending');
    expect(pub.body.products.map((p) => p.status)).toEqual(['approved']); // filter ignored, still approved-only
    expect((await request(app).get('/api/products/moderation-counts')).status).toBe(401);
  });
});
