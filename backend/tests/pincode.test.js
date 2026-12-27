const request = require('./helpers/request');
const axios = require('axios');
const app = require('../index');
const pincodeService = require('../services/pincodeService');

jest.mock('axios');
beforeEach(() => { pincodeService.clearCache(); axios.get.mockReset(); });

const found = [{ Status: 'Success', PostOffice: [{ Name: 'Bazargate', District: 'Mumbai', State: 'Maharashtra' }, { Name: 'Fort', District: 'Mumbai', State: 'Maharashtra' }] }];

describe('GET /api/pincode/:pin', () => {
  it('fills city and state for a real pincode, and caches the answer', async () => {
    axios.get.mockResolvedValue({ data: found });
    const a = await request(app).get('/api/pincode/400001');
    expect(a.status).toBe(200);
    expect(a.body.data).toMatchObject({ valid: true, city: 'Mumbai', state: 'Maharashtra', areas: ['Bazargate', 'Fort'] });
    await request(app).get('/api/pincode/400001');
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed pincodes without calling the directory', async () => {
    for (const bad of ['12345', '0123456', 'abcdef', '40000a']) {
      const r = await request(app).get(`/api/pincode/${bad}`);
      expect(r.status).toBe(400);
      expect(r.body.data.valid).toBe(false);
    }
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('says a well-formed but non-existent pincode is invalid', async () => {
    axios.get.mockResolvedValue({ data: [{ Status: 'Error', PostOffice: null }] });
    const r = await request(app).get('/api/pincode/999999');
    expect(r.status).toBe(404);
    expect(r.body.data).toMatchObject({ valid: false, reason: 'This pincode does not exist' });
  });

  it('does not block anyone when the directory is down, and does not cache the outage', async () => {
    axios.get.mockRejectedValueOnce(new Error('timeout'));
    const r = await request(app).get('/api/pincode/400001');
    expect(r.status).toBe(200);
    expect(r.body.data.valid).toBeNull();
    axios.get.mockResolvedValue({ data: found });
    expect((await request(app).get('/api/pincode/400001')).body.data.valid).toBe(true);
  });
});

describe('addresses must carry a well-formed pincode', () => {
  const { createCustomer, tokenFor, testShippingAddress } = require('./helpers/factories');
  const db = require('./helpers/db');
  beforeAll(() => db.connect());
  afterAll(() => db.disconnect());

  it('refuses a bad zipCode when saving an address', async () => {
    const c = await createCustomer();
    const body = { street: '1 Main', city: 'Mumbai', state: 'Maharashtra', zipCode: '12', country: 'India' };
    const bad = await request(app).post('/api/auth/addresses').set('Authorization', `Bearer ${tokenFor(c)}`).send(body);
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toMatch(/valid 6-digit pincode/);
    const good = await request(app).post('/api/auth/addresses').set('Authorization', `Bearer ${tokenFor(c)}`).send({ ...body, zipCode: '400001' });
    expect(good.status).toBeLessThan(300);
    expect(testShippingAddress().zipCode).toBe('400001');
  });
});
