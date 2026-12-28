const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const { createAdmin, createCustomer, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('support email setting', () => {
  it('is empty by default, public to read, and exposes nothing else', async () => {
    const res = await request(app).get('/api/settings/public');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ supportEmail: '' });
  });

  it('can be set by an admin, then read publicly; bad values are rejected; customers cannot set it', async () => {
    const admin = await createAdmin();
    const token = tokenFor(admin, 'admin');
    const put = (body, t = token) => request(app).put('/api/settings').set('Authorization', `Bearer ${t}`).send(body);

    expect((await put({ supportEmail: 'not an email' })).status).toBe(400);
    expect((await put({ supportEmail: 'Help@Example.com ' })).status).toBe(200);
    expect((await request(app).get('/api/settings/public')).body.data.supportEmail).toBe('help@example.com');

    const customer = await createCustomer();
    expect((await put({ supportEmail: 'x@y.com' }, tokenFor(customer))).status).toBeGreaterThanOrEqual(401);

    expect((await put({ supportEmail: '' })).status).toBe(200); // clearing is allowed
    expect((await request(app).get('/api/settings/public')).body.data.supportEmail).toBe('');
  });
});
