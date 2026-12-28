const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const CATEGORIES = require('../utils/categoryData');
const { createSeller, createAdmin, createBrand, createProduct, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('GET /api/categories/summary', () => {
  it('is admin-only', async () => {
    const seller = await createSeller();
    const res = await request(app).get('/api/categories/summary').set('Authorization', `Bearer ${tokenFor(seller)}`);
    expect(res.status).toBe(403);
  });

  it('returns the real taxonomy with live product counts', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const first = CATEGORIES[0];
    await createProduct({ seller, brand, category: first.category, subcategory: first.subcategories[0] });
    await createProduct({ seller, brand, category: first.category, subcategory: first.subcategories[0] });

    const admin = await createAdmin();
    const res = await request(app).get('/api/categories/summary').set('Authorization', `Bearer ${tokenFor(admin, 'admin')}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(CATEGORIES.length);
    const row = res.body.data.find((c) => c.category === first.category);
    expect(row.productCount).toBe(2);
    expect(row.subcategories[0].productCount).toBe(2);
    expect(res.body.data.find((c) => c.category === CATEGORIES[1].category).productCount).toBe(0);
  });

  it('no longer exposes the dead write endpoints', async () => {
    const admin = await createAdmin();
    const res = await request(app).post('/api/categories').set('Authorization', `Bearer ${tokenFor(admin, 'admin')}`).send({ name: 'X' });
    expect(res.status).toBe(404);
  });
});
