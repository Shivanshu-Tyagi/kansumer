const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const BrandLead = require('../models/BrandLead');
const { createSeller, createCustomer, createAdmin, createBrand, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const createLead = (overrides = {}) => BrandLead.create({ brandName: 'Test Lead Co', ...overrides });

describe('Brand Leads — admin-only access', () => {
  it('rejects a seller token on every route (403)', async () => {
    const seller = await createSeller();
    const token = tokenFor(seller);
    const lead = await createLead();

    const results = await Promise.all([
      request(app).get('/api/brand-leads').set('Authorization', `Bearer ${token}`),
      request(app).get(`/api/brand-leads/${lead._id}`).set('Authorization', `Bearer ${token}`),
      request(app).post('/api/brand-leads').set('Authorization', `Bearer ${token}`).send({ brandName: 'X' }),
      request(app).put(`/api/brand-leads/${lead._id}`).set('Authorization', `Bearer ${token}`).send({ notes: 'x' }),
      request(app).patch(`/api/brand-leads/${lead._id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'contacted' }),
      request(app).patch(`/api/brand-leads/${lead._id}/link`).set('Authorization', `Bearer ${token}`).send({ brandId: lead._id }),
      request(app).delete(`/api/brand-leads/${lead._id}`).set('Authorization', `Bearer ${token}`),
    ]);
    results.forEach((res) => expect(res.status).toBe(403));
  });

  it('rejects a customer token on every route (403)', async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer);
    const lead = await createLead();

    const res = await request(app).get('/api/brand-leads').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    const res2 = await request(app).post('/api/brand-leads').set('Authorization', `Bearer ${token}`).send({ brandName: 'X' });
    expect(res2.status).toBe(403);
  });

  it('rejects an unauthenticated request (401)', async () => {
    const res = await request(app).get('/api/brand-leads');
    expect(res.status).toBe(401);
  });
});

describe('Brand Leads — CRUD and pipeline (admin)', () => {
  const adminAuth = async () => {
    const admin = await createAdmin();
    return `Bearer ${tokenFor(admin, 'admin')}`;
  };

  it('creates a lead defaulting to status "lead"', async () => {
    const auth = await adminAuth();
    const res = await request(app)
      .post('/api/brand-leads')
      .set('Authorization', auth)
      .send({ brandName: 'Emerging Co', category: 'Fashion', potential: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('lead');
    expect(res.body.data.brandName).toBe('Emerging Co');
  });

  it('rejects creating a lead without brandName', async () => {
    const auth = await adminAuth();
    const res = await request(app).post('/api/brand-leads').set('Authorization', auth).send({ category: 'Fashion' });
    expect(res.status).toBe(400);
  });

  it('walks a lead through the full pipeline sequence', async () => {
    const auth = await adminAuth();
    const lead = await createLead();
    const sequence = BrandLead.PIPELINE_STATUSES;

    for (const status of sequence) {
      const res = await request(app)
        .patch(`/api/brand-leads/${lead._id}/status`)
        .set('Authorization', auth)
        .send({ status });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe(status);
    }
  });

  it('rejects an invalid status transition', async () => {
    const auth = await adminAuth();
    const lead = await createLead();
    const res = await request(app)
      .patch(`/api/brand-leads/${lead._id}/status`)
      .set('Authorization', auth)
      .send({ status: 'not_a_real_status' });
    expect(res.status).toBe(400);
  });

  it('links a lead to a real Brand once one exists, without touching the Brand itself', async () => {
    const auth = await adminAuth();
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const lead = await createLead({ brandName: brand.name });

    const res = await request(app)
      .patch(`/api/brand-leads/${lead._id}/link`)
      .set('Authorization', auth)
      .send({ brandId: brand._id.toString() });

    expect(res.status).toBe(200);
    expect(res.body.data.linkedBrand._id).toBe(brand._id.toString());
  });

  it('404s linking to a brand that does not exist', async () => {
    const auth = await adminAuth();
    const lead = await createLead();
    const res = await request(app)
      .patch(`/api/brand-leads/${lead._id}/link`)
      .set('Authorization', auth)
      .send({ brandId: '000000000000000000000000' });
    expect(res.status).toBe(404);
  });

  it('updates general fields via PUT without touching status', async () => {
    const auth = await adminAuth();
    const lead = await createLead({ status: 'negotiation' });
    const res = await request(app)
      .put(`/api/brand-leads/${lead._id}`)
      .set('Authorization', auth)
      .send({ notes: 'Called twice, waiting on samples.', priority: 'high' });

    expect(res.status).toBe(200);
    expect(res.body.data.notes).toBe('Called twice, waiting on samples.');
    expect(res.body.data.priority).toBe('high');
    expect(res.body.data.status).toBe('negotiation');
  });

  it('deletes a lead', async () => {
    const auth = await adminAuth();
    const lead = await createLead();
    const res = await request(app).delete(`/api/brand-leads/${lead._id}`).set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(await BrandLead.findById(lead._id)).toBeNull();
  });

  it('filters the list by status', async () => {
    const auth = await adminAuth();
    await createLead({ brandName: 'A', status: 'lead' });
    await createLead({ brandName: 'B', status: 'approved' });

    const res = await request(app).get('/api/brand-leads?status=approved').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].brandName).toBe('B');
  });
});
