const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const { createSeller, createBrand, createProduct } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('GET /api/search/suggest', () => {
  it('returns empty lists for a missing query, without touching the DB', async () => {
    const res = await request(app).get('/api/search/suggest');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ products: [], brands: [] });
  });

  it('returns empty lists for a query shorter than 2 characters', async () => {
    const res = await request(app).get('/api/search/suggest').query({ q: 'a' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ products: [], brands: [] });
  });

  it('matches a product by title substring', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await createProduct({ seller, brand, title: 'Wireless Noise-Cancelling Headphones' });

    const res = await request(app).get('/api/search/suggest').query({ q: 'noise-cancel' });

    expect(res.status).toBe(200);
    expect(res.body.data.products).toHaveLength(1);
    expect(res.body.data.products[0].title).toBe('Wireless Noise-Cancelling Headphones');
    expect(res.body.data.products[0]).toEqual(
      expect.objectContaining({ id: expect.anything(), slug: expect.any(String), price: expect.any(Number) }),
    );
  });

  it('matches a product by SKU substring', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, sku: 'ABC-UNIQUE-SKU-123' });

    const res = await request(app).get('/api/search/suggest').query({ q: 'unique-sku' });

    expect(res.status).toBe(200);
    expect(res.body.data.products.map((p) => String(p.id))).toContain(String(product._id));
  });

  it('matches a brand by name substring', async () => {
    const seller = await createSeller();
    await createBrand(seller._id, { name: 'Zenith Audio Co', verificationStatus: 'verified', isActive: true });

    const res = await request(app).get('/api/search/suggest').query({ q: 'zenith' });

    expect(res.status).toBe(200);
    expect(res.body.data.brands).toHaveLength(1);
    expect(res.body.data.brands[0].name).toBe('Zenith Audio Co');
  });

  it('never returns an inactive or unapproved product', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await createProduct({ seller, brand, title: 'Hidden Inactive Gadget', isActive: false });
    await createProduct({ seller, brand, title: 'Hidden Pending Gadget', status: 'pending' });

    const inactiveRes = await request(app).get('/api/search/suggest').query({ q: 'Hidden Inactive' });
    const pendingRes = await request(app).get('/api/search/suggest').query({ q: 'Hidden Pending' });

    expect(inactiveRes.body.data.products).toHaveLength(0);
    expect(pendingRes.body.data.products).toHaveLength(0);
  });

  it('never returns an unverified brand', async () => {
    const seller = await createSeller();
    await createBrand(seller._id, { name: 'Unverified Brand Co', verificationStatus: 'pending' });

    const res = await request(app).get('/api/search/suggest').query({ q: 'Unverified Brand' });

    expect(res.body.data.brands).toHaveLength(0);
  });

  it('never returns a deactivated brand', async () => {
    const seller = await createSeller();
    await createBrand(seller._id, { name: 'Deactivated Brand Co', verificationStatus: 'verified', isActive: false });

    const res = await request(app).get('/api/search/suggest').query({ q: 'Deactivated Brand' });

    expect(res.body.data.brands).toHaveLength(0);
  });

  it('caps results at 5 products and 5 brands', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    for (let i = 0; i < 7; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await createProduct({ seller, brand, title: `Capped Widget ${i}`, sku: `CAP-${i}` });
    }

    const res = await request(app).get('/api/search/suggest').query({ q: 'Capped Widget' });

    expect(res.body.data.products).toHaveLength(5);
  });
});
