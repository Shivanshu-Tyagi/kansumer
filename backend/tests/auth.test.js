const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const { createCustomer, unique } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('POST /api/auth/register', () => {
  it('creates an account and returns usable tokens when mail is not configured', async () => {
    const email = `${unique('newuser')}@example.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'New User', email, password: 'password123' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    // No ZeptoMail credentials in the test env (see setupEnv.js) -
    // registration must fall back to immediate activation, not hang waiting
    // on a verification step nothing can complete.
    expect(res.body.data.requiresVerification).toBe(false);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.email).toBe(email);
  });

  it('rejects a duplicate email', async () => {
    const email = `${unique('dupe')}@example.com`;
    await request(app).post('/api/auth/register').send({ name: 'First User', email, password: 'password123' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Second User', email, password: 'password123' });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    const user = await createCustomer({ password: 'correct-password' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'correct-password' });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.email).toBe(user.email);
  });

  it('rejects the wrong password', async () => {
    const user = await createCustomer({ password: 'correct-password' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('rejects a deactivated account even with the correct password', async () => {
    const user = await createCustomer({ password: 'correct-password', isActive: false });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'correct-password' });

    // 403, not 401: the credentials are valid, the account is just disabled
    // (see authService.loginUser) — distinct from a wrong password.
    expect(res.status).toBe(403);
  });
});

describe('GET /api/auth/profile', () => {
  it('requires a valid token', async () => {
    const res = await request(app).get('/api/auth/profile');
    expect(res.status).toBe(401);
  });

  it('returns the authenticated user for a valid token', async () => {
    const user = await createCustomer();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'password123' });

    const res = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${login.body.data.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(user.email);
  });
});
