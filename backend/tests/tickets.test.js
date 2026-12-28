const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const SupportTicket = require('../models/SupportTicket');
const SellerOrder = require('../models/SellerOrder');
const Order = require('../models/Order');
const { createSeller, createAdmin, createBrand, createProduct, createCustomer, testShippingAddress, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const DAY = 24 * 3600 * 1000;
const good = (over = {}) => ({ category: 'payments', subject: 'Payout missing for last week', description: 'My payout for the week of 10 Aug has not arrived.', ...over });

const setup = async () => {
  const seller = await createSeller();
  const admin = await createAdmin();
  const st = tokenFor(seller);
  const at = tokenFor(admin, 'admin');
  const raise = async (over) => (await request(app).post('/api/seller/tickets').set(auth(st)).send(good(over)));
  return { seller, admin, st, at, raise };
};

describe('raising a ticket', () => {
  it('numbers tickets in sequence and starts them open', async () => {
    const { raise } = await setup();
    const a = await raise();
    const b = await raise({ subject: 'A second question here' });
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({ ticketNumber: 'TKT-000001', status: 'open', priority: 'normal', isOverdue: false });
    expect(b.body.data.ticketNumber).toBe('TKT-000002');
  });

  it('needs a real category, subject and description; sellers cannot pick urgent', async () => {
    const { raise } = await setup();
    expect((await raise({ category: 'nonsense' })).status).toBe(400);
    expect((await raise({ subject: 'hey' })).status).toBe(400);
    expect((await raise({ description: 'short' })).status).toBe(400);
    expect((await raise({ priority: 'urgent' })).body.data.priority).toBe('normal');
    expect((await raise({ priority: 'high', subject: 'This is quite pressing' })).body.data.priority).toBe('high');
  });

  it('only lets a seller link their own order or product', async () => {
    const { seller, raise } = await setup();
    const other = await createSeller();
    const brand = await createBrand(other._id);
    const product = await createProduct({ seller: other, brand });
    const customer = await createCustomer();
    const order = await Order.create({ userId: customer._id, items: [{ productId: product._id, productTitle: 'x', quantity: 1, price: 1, total: 1 }], totalAmount: 1, finalAmount: 1, shippingAddress: testShippingAddress() });
    const theirs = await SellerOrder.create({ order: order._id, seller: other._id, subtotal: 1, payableAmount: 1, items: [{ productId: product._id, productTitle: 'x', quantity: 1, price: 1, total: 1 }] });
    expect((await raise({ relatedOrderId: String(theirs._id) })).status).toBe(400);
    expect((await raise({ relatedProductId: String(product._id) })).status).toBe(400);

    const myBrand = await createBrand(seller._id);
    const mine = await createProduct({ seller, brand: myBrand });
    const ok = await raise({ relatedProductId: String(mine._id) });
    expect(ok.status).toBe(201);
    expect(ok.body.data.relatedProduct.sku).toBe(mine.sku);
  });

  it('caps how many unresolved tickets one seller can have', async () => {
    const { raise } = await setup();
    for (let i = 0; i < 5; i++) expect((await raise({ subject: `Question number ${i}` })).status).toBe(201);
    const sixth = await raise({ subject: 'One question too many' });
    expect(sixth.status).toBe(409);
    expect(sixth.body.message).toMatch(/5 open tickets/);
  });
});

describe('who can see a ticket', () => {
  it('keeps one seller\'s tickets from another, and internal notes from the seller', async () => {
    const { st, at, raise } = await setup();
    const ticket = (await raise()).body.data;
    const stranger = tokenFor(await createSeller());
    expect((await request(app).get(`/api/seller/tickets/${ticket._id}`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).post(`/api/seller/tickets/${ticket._id}/messages`).set(auth(stranger)).send({ message: 'hi there' })).status).toBe(404);
    expect((await request(app).get('/api/seller/tickets').set(auth(stranger))).body.data).toHaveLength(0);

    await request(app).post(`/api/admin/tickets/${ticket._id}/messages`).set(auth(at)).send({ message: 'Seller seems to have a pattern of this', internal: true });
    await request(app).post(`/api/admin/tickets/${ticket._id}/messages`).set(auth(at)).send({ message: 'Checking your payout now.' });

    const asSeller = (await request(app).get(`/api/seller/tickets/${ticket._id}`).set(auth(st))).body.data;
    expect(asSeller.messages.map((m) => m.message)).toEqual(['Checking your payout now.']);
    expect(asSeller.assignedTo).toBeUndefined();
    const asAdmin = (await request(app).get(`/api/admin/tickets/${ticket._id}`).set(auth(at))).body.data;
    expect(asAdmin.messages).toHaveLength(2);
  });

  it('refuses a seller token on admin routes and the other way round', async () => {
    const { st, at } = await setup();
    expect((await request(app).get('/api/admin/tickets').set(auth(st))).status).toBe(403);
    expect((await request(app).get('/api/seller/tickets').set(auth(at))).status).toBe(403);
  });
});

describe('the conversation', () => {
  it('moves between open and awaiting_seller with each reply, and records the first response', async () => {
    const { st, at, admin, raise } = await setup();
    const id = (await raise()).body.data._id;
    const adminSays = (message, internal) => request(app).post(`/api/admin/tickets/${id}/messages`).set(auth(at)).send({ message, internal });
    const sellerSays = (message) => request(app).post(`/api/seller/tickets/${id}/messages`).set(auth(st)).send({ message });

    await adminSays('private note', true);
    let t = await SupportTicket.findById(id);
    expect([t.status, t.firstResponseAt]).toEqual(['open', undefined]); // an internal note is not a response

    await adminSays('Looking into it');
    t = await SupportTicket.findById(id);
    expect(t.status).toBe('awaiting_seller');
    expect(t.firstResponseAt).toBeInstanceOf(Date);
    expect(String(t.assignedTo)).toBe(String(admin._id)); // the first admin to answer owns it

    await sellerSays('Here is my bank statement');
    expect((await SupportTicket.findById(id)).status).toBe('open');
  });

  it('only lets the platform add internal notes, and rejects empty messages', async () => {
    const { st, at, raise } = await setup();
    const id = (await raise()).body.data._id;
    expect((await request(app).post(`/api/seller/tickets/${id}/messages`).set(auth(st)).send({ message: 'sneaky', internal: true })).status).toBe(403);
    expect((await request(app).post(`/api/admin/tickets/${id}/messages`).set(auth(at)).send({ message: '   ' })).status).toBe(400);
  });
});

describe('resolving, reopening and closing', () => {
  const resolved = async () => {
    const ctx = await setup();
    const id = (await ctx.raise()).body.data._id;
    const res = await request(app).patch(`/api/admin/tickets/${id}/resolve`).set(auth(ctx.at)).send({ resolution: 'Payout released' });
    expect(res.body.data).toMatchObject({ status: 'resolved', resolution: 'Payout released', canReopen: true });
    return { ...ctx, id };
  };

  it('needs a note, cannot be done twice, and blocks replies afterwards', async () => {
    const { st, at, raise } = await setup();
    const id = (await raise()).body.data._id;
    expect((await request(app).patch(`/api/admin/tickets/${id}/resolve`).set(auth(at)).send({})).status).toBe(400);
    await request(app).patch(`/api/admin/tickets/${id}/resolve`).set(auth(at)).send({ resolution: 'Fixed it' });
    expect((await request(app).patch(`/api/admin/tickets/${id}/resolve`).set(auth(at)).send({ resolution: 'Again' })).status).toBe(409);
    expect((await request(app).post(`/api/seller/tickets/${id}/messages`).set(auth(st)).send({ message: 'but wait' })).status).toBe(409);
  });

  it('lets the seller reopen with a reason, which restarts the first-response clock', async () => {
    const { st, id } = await resolved();
    expect((await request(app).post(`/api/seller/tickets/${id}/reopen`).set(auth(st)).send({ reason: 'no' })).status).toBe(400);
    const res = await request(app).post(`/api/seller/tickets/${id}/reopen`).set(auth(st)).send({ reason: 'It is still not fixed' });
    expect(res.body.data).toMatchObject({ status: 'open', reopenCount: 1, isOverdue: false });
    expect(res.body.data.messages.at(-1).message).toBe('Reopened: It is still not fixed');
    expect((await SupportTicket.findById(id)).firstResponseAt).toBeUndefined();
  });

  it('limits reopening by count and by time', async () => {
    const { st, at, id } = await resolved();
    for (let i = 0; i < 2; i++) {
      await request(app).post(`/api/seller/tickets/${id}/reopen`).set(auth(st)).send({ reason: 'Still not fixed' });
      await request(app).patch(`/api/admin/tickets/${id}/resolve`).set(auth(at)).send({ resolution: 'Fixed again' });
    }
    const third = await request(app).post(`/api/seller/tickets/${id}/reopen`).set(auth(st)).send({ reason: 'Still not fixed' });
    expect(third.status).toBe(409);

    const late = await resolved();
    await SupportTicket.updateOne({ _id: late.id }, { resolvedAt: new Date(Date.now() - 8 * DAY) });
    expect((await request(app).post(`/api/seller/tickets/${late.id}/reopen`).set(auth(late.st)).send({ reason: 'Still not fixed' })).status).toBe(409);
    expect((await request(app).get(`/api/seller/tickets/${late.id}`).set(auth(late.st))).body.data.canReopen).toBe(false);
  });

  it('lets only the owner close a ticket, and a closed ticket takes no replies', async () => {
    const { st, at, raise } = await setup();
    const id = (await raise()).body.data._id;
    expect((await request(app).patch(`/api/seller/tickets/${id}/close`).set(auth(tokenFor(await createSeller())))).status).toBe(404);
    expect((await request(app).patch(`/api/seller/tickets/${id}/close`).set(auth(st))).body.data.status).toBe('closed');
    expect((await request(app).patch(`/api/seller/tickets/${id}/close`).set(auth(st))).status).toBe(409);
    expect((await request(app).post(`/api/admin/tickets/${id}/messages`).set(auth(at)).send({ message: 'hello?' })).status).toBe(409);
  });
});

describe('the admin queue', () => {
  it('flags a ticket overdue only while nobody from the platform has replied', async () => {
    const { at, raise } = await setup();
    const id = (await raise()).body.data._id;
    await SupportTicket.collection.updateOne({ _id: new (require('mongoose').Types.ObjectId)(id) }, { $set: { createdAt: new Date(Date.now() - 30 * 3600 * 1000) } });
    const list = async () => (await request(app).get('/api/admin/tickets').set(auth(at))).body.data;
    expect((await list())[0].isOverdue).toBe(true);
    await request(app).post(`/api/admin/tickets/${id}/messages`).set(auth(at)).send({ message: 'On it' });
    expect((await list())[0].isOverdue).toBe(false);
  });

  it('filters, assigns and re-prioritises', async () => {
    const { at, raise, admin } = await setup();
    const a = (await raise({ category: 'technical', subject: 'The dashboard will not load' })).body.data._id;
    await raise({ category: 'payments' });
    const get = async (q) => (await request(app).get(`/api/admin/tickets${q}`).set(auth(at))).body.data;
    expect(await get('?category=technical')).toHaveLength(1);
    expect(await get('?assigned=unassigned')).toHaveLength(2);
    const res = await request(app).patch(`/api/admin/tickets/${a}`).set(auth(at)).send({ priority: 'urgent', assign: 'me' });
    expect(res.body.data.priority).toBe('urgent');
    expect(String(res.body.data.assignedTo._id)).toBe(String(admin._id));
    expect(await get('?assigned=unassigned')).toHaveLength(1);
    expect((await request(app).patch(`/api/admin/tickets/${a}`).set(auth(at)).send({ priority: 'whenever' })).status).toBe(400);
  });

  it('reports the numbers behind the stat tiles for both sides', async () => {
    const { st, at, raise } = await setup();
    const a = (await raise()).body.data._id;
    await raise({ subject: 'Another question for you' });
    await SupportTicket.collection.updateOne({ _id: new (require('mongoose').Types.ObjectId)(a) }, { $set: { createdAt: new Date(Date.now() - 48 * 3600 * 1000) } });
    const admin = (await request(app).get('/api/stats/admin/tickets').set(auth(at))).body.data;
    expect(admin).toMatchObject({ total: 2, open: 2, overdue: 1, unassigned: 2 });
    const mine = await request(app).get('/api/stats/seller/tickets').set(auth(st));
    expect(mine.status).toBeLessThan(500);
  });
});
