const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const { createCustomer, tokenFor } = require('./helpers/factories');
const { generateTokens } = require('../middleware/auth');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const change = (token, body) =>
  request(app).put('/api/auth/password').set('Authorization', `Bearer ${token}`).send(body);

describe('PUT /api/auth/password', () => {
  it('rejects a wrong current password and an unchanged password', async () => {
    const user = await createCustomer(); // password123
    const token = tokenFor(user);

    expect((await change(token, { currentPassword: 'nope-nope', newPassword: 'BrandNew123!' })).status).toBe(400);
    expect((await change(token, { currentPassword: 'password123', newPassword: 'password123' })).status).toBe(400);
  });

  it('changes the password, keeps this session alive, and revokes older sessions', async () => {
    const user = await createCustomer();
    // an "other device" token issued a couple of seconds ago
    const jwt = require('jsonwebtoken');
    const old = jwt.sign({ id: user._id, type: 'user', kind: 'access', iat: Math.floor(Date.now() / 1000) - 5 }, process.env.JWT_SECRET);

    const res = await change(tokenFor(user), { currentPassword: 'password123', newPassword: 'BrandNew123!' });
    expect(res.status).toBe(200);

    // fresh tokens returned by the change still work
    const me = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);

    // the other device is signed out
    const stale = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${old}`);
    expect(stale.status).toBe(401);

    // and can log in only with the new password
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'BrandNew123!' });
    expect(login.status).toBe(200);
  });
});

describe('KYC document PDF check', () => {
  it('rejects a file claiming to be a PDF that has no PDF header', async () => {
    const { createSeller } = require('./helpers/factories');
    const seller = await createSeller();
    const res = await request(app)
      .post('/api/seller/profile/documents')
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .field('type', 'panDocument')
      .attach('document', Buffer.from('<script>alert(1)</script>'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid PDF/);

    const ok = await request(app)
      .post('/api/seller/profile/documents')
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .field('type', 'panDocument')
      .attach('document', Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(ok.body.message || '').not.toMatch(/not a valid PDF/);
  });
});

describe('POST /api/auth/refresh', () => {
  const refresh = (refreshToken) => request(app).post('/api/auth/refresh').send({ refreshToken });

  it('exchanges a valid refresh token for a working new token pair', async () => {
    const user = await createCustomer();
    const { refreshToken } = generateTokens(user, 'user');

    const res = await refresh(refreshToken);
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));

    const me = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);
  });

  it('rejects garbage, and an access token presented as a refresh token', async () => {
    const user = await createCustomer();
    expect((await refresh('not-a-token')).status).toBe(401);
    expect((await refresh(generateTokens(user, 'user').accessToken)).status).toBe(401);
  });

  it('rejects refresh tokens issued before a password change and for deactivated accounts', async () => {
    const jwt = require('jsonwebtoken');
    const user = await createCustomer();
    const old = jwt.sign({ id: user._id, type: 'user', kind: 'refresh', iat: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_REFRESH_SECRET);

    await change(tokenFor(user), { currentPassword: 'password123', newPassword: 'BrandNew123!' });
    expect((await refresh(old)).status).toBe(401);

    const other = await createCustomer();
    const { refreshToken } = generateTokens(other, 'user');
    other.isActive = false;
    await other.save();
    expect((await refresh(refreshToken)).status).toBe(401);
  });
});
