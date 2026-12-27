const request = require('./helpers/request');
const XLSX = require('xlsx');
const app = require('../index');
const db = require('./helpers/db');
const Brand = require('../models/Brand');
const Product = require('../models/Product');
const { createSeller, createBrand, createProduct, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const CATEGORY = 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes';
const body = (over = {}) => ({
  title: 'Handwoven cotton rug', shortDescription: 'A soft handwoven rug for living rooms.',
  longDescription: 'Handwoven from 100% cotton in a 120 x 180 cm size. Machine washable, colour-fast and easy to care for.',
  category: CATEGORY, sku: 'MB-1', price: 1500, compareAtPrice: 2000, images: ['product-rug.jpg'], stock: 5, dispatchTimeDays: 2, returnWindowDays: 7, ...over,
});
const verified = (over = {}) => ({ verificationStatus: 'verified', isActive: true, ...over });

describe('a seller with several brands', () => {
  it('can add brands, each starting unverified, with different names', async () => {
    const seller = await createSeller();
    const t = tokenFor(seller);
    const add = (name) => request(app).post('/api/seller/brands').set(auth(t)).send({ name, description: 'x' });
    const a = await add('Terra Loom');
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({ name: 'Terra Loom', verificationStatus: 'draft' });
    expect((await add('terra loom')).status).toBe(409); // same name, different capitals
    expect((await add('Loom Kids')).status).toBe(201);
    const list = (await request(app).get('/api/seller/brands').set(auth(t))).body.data;
    expect(list.map((b) => b.name)).toEqual(['Terra Loom', 'Loom Kids']);
    expect(list[0].productCount).toBe(0);
  });

  it('gives different sellers\' brands different storefront slugs even for the same name', async () => {
    const [s1, s2] = [await createSeller(), await createSeller()];
    const mk = (s) => request(app).post('/api/seller/brands').set(auth(tokenFor(s))).send({ name: 'Same Name' });
    const a = (await mk(s1)).body.data;
    const b = (await mk(s2)).body.data;
    expect(a.slug).not.toBe(b.slug);
  });

  it('caps how many brands one seller can have', async () => {
    const seller = await createSeller();
    for (let i = 0; i < Brand.MAX_BRANDS_PER_SELLER; i++) await createBrand(seller._id, { name: `Brand ${i}` });
    const res = await request(app).post('/api/seller/brands').set(auth(tokenFor(seller))).send({ name: 'One too many' });
    expect(res.status).toBe(409);
  });

  it('edits only its own brands, and an edited verified brand goes back to review', async () => {
    const seller = await createSeller();
    const other = await createSeller();
    const mine = await createBrand(seller._id, verified({ name: 'Mine' }));
    const theirs = await createBrand(other._id, verified({ name: 'Theirs' }));
    const t = tokenFor(seller);
    expect((await request(app).put(`/api/seller/brands/${theirs._id}`).set(auth(t)).send({ description: 'hijack' })).status).toBe(404);
    const cosmetic = await request(app).put(`/api/seller/brands/${mine._id}`).set(auth(t)).send({ description: 'New story' });
    expect(cosmetic.body.data).toMatchObject({ description: 'New story', verificationStatus: 'verified' });
    const rename = await request(app).put(`/api/seller/brands/${mine._id}`).set(auth(t)).send({ name: 'Mine Renamed' });
    expect(rename.body.data).toMatchObject({ name: 'Mine Renamed', verificationStatus: 'under_review' });
  });

  it('deletes a brand only while it has no products', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, verified());
    const t = tokenFor(seller);
    await createProduct({ seller, brand });
    expect((await request(app).delete(`/api/seller/brands/${brand._id}`).set(auth(t))).status).toBe(409);
    const empty = await createBrand(seller._id, { name: 'Empty brand' });
    expect((await request(app).delete(`/api/seller/brands/${empty._id}`).set(auth(t))).status).toBe(200);
  });

  it('keeps the older single-brand endpoints working', async () => {
    const seller = await createSeller();
    const t = tokenFor(seller);
    expect((await request(app).get('/api/seller/brand').set(auth(t))).body.data).toBeNull();
    expect((await request(app).put('/api/seller/brand').set(auth(t)).send({ name: 'First Brand' })).status).toBe(201);
    await request(app).post('/api/seller/brands').set(auth(t)).send({ name: 'Second Brand' });
    expect((await request(app).get('/api/seller/brand').set(auth(t))).body.data.name).toBe('First Brand');
    const edited = await request(app).put('/api/seller/brand').set(auth(t)).send({ description: 'updated' });
    expect(edited.status).toBe(200);
    expect(await Brand.countDocuments({ seller: seller._id })).toBe(2);
  });
});

describe('listing a product with several brands', () => {
  const setup = async () => {
    const seller = await createSeller();
    const a = await createBrand(seller._id, verified({ name: 'Brand A' }));
    const b = await createBrand(seller._id, verified({ name: 'Brand B' }));
    const pending = await createBrand(seller._id, { name: 'Brand Pending', verificationStatus: 'pending' });
    const t = tokenFor(seller);
    const post = (over) => request(app).post('/api/products').set(auth(t)).send(body(over));
    return { seller, a, b, pending, t, post };
  };

  it('needs a brand to be named, and lists under the one chosen', async () => {
    const { a, b, post } = await setup();
    const none = await post({ sku: 'MB-2' });
    expect(none.status).toBe(400);
    expect(none.body.message).toMatch(/which of your brands/);
    const res = await post({ sku: 'MB-3', brandId: String(b._id) });
    expect(res.status).toBe(201);
    expect(String((await Product.findById(res.body.data._id)).brand)).toBe(String(b._id));
    expect(String(a._id)).not.toBe(String(b._id));
  });

  it('refuses a brand that is not the seller\'s, or is not verified yet', async () => {
    const { pending, post } = await setup();
    const stranger = await createBrand((await createSeller())._id, verified({ name: 'Not mine' }));
    expect((await post({ sku: 'MB-4', brandId: String(stranger._id) })).status).toBe(400);
    const unverified = await post({ sku: 'MB-5', brandId: String(pending._id) });
    expect(unverified.status).toBe(403);
    expect(unverified.body.message).toMatch(/Brand Pending/);
  });

  it('still defaults to the only brand a seller has', async () => {
    const seller = await createSeller();
    await createBrand(seller._id, verified());
    const res = await request(app).post('/api/products').set(auth(tokenFor(seller))).send(body({ sku: 'MB-6' }));
    expect(res.status).toBe(201);
  });

  it('moves a product to another verified brand of the seller and re-queues a live one for review', async () => {
    const { seller, a, b, pending, t } = await setup();
    const product = await createProduct({ seller, brand: a, status: 'approved' });
    const put = (brandId) => request(app).put(`/api/products/${product._id}`).set(auth(t)).send({ brandId });
    expect((await put(String(pending._id))).status).toBe(400);
    expect((await put(String((await createBrand((await createSeller())._id, verified({ name: 'Other' })))._id))).status).toBe(400);
    expect((await put(String(b._id))).status).toBe(200);
    const moved = await Product.findById(product._id);
    expect(String(moved.brand)).toBe(String(b._id));
    expect(moved.status).toBe('pending');
  });
});

describe('bulk upload with several brands', () => {
  const HEADERS = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug', 'Brand'];
  const row = (o) => ({
    Title: 'Cotton rug large', 'Short Description': 'A soft handwoven rug for living rooms.', 'Long Description': 'Handwoven from cotton in a large size, machine washable and colour-fast.',
    Category: 'Automotive, Car & Accessories', Subcategory: '', SKU: 'B1', Price: 100, 'Compare At Price': 150, Cost: 0, Stock: 5, Weight: 0, 'Weight Unit': 'kg', 'Meta Title': '', 'Meta Description': '', 'URL Slug': '', Brand: '', ...o,
  });
  const csv = (rows) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: HEADERS }), 'P');
    return XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
  };

  it('uses the Brand column, the chosen default, and flags the rest', async () => {
    const seller = await createSeller();
    const a = await createBrand(seller._id, verified({ name: 'Brand A' }));
    const b = await createBrand(seller._id, verified({ name: 'Brand B' }));
    await createBrand(seller._id, { name: 'Brand Pending', verificationStatus: 'pending' });
    const upload = (rows, fields = {}) => {
      let r = request(app).post('/api/products/upload').set(auth(tokenFor(seller)));
      Object.entries(fields).forEach(([k, v]) => { r = r.field(k, v); });
      return r.attach('file', csv(rows), { filename: 'p.csv', contentType: 'text/csv' });
    };
    const res = await upload([
      row({ SKU: 'N1', 'URL Slug': 'n-1', Brand: 'brand b' }),
      row({ SKU: 'N2', 'URL Slug': 'n-2' }), // blank → the upload's default (A)
      row({ SKU: 'N3', 'URL Slug': 'n-3', Brand: 'Brand Pending' }),
      row({ SKU: 'N4', 'URL Slug': 'n-4', Brand: 'Nobody' }),
    ], { brandId: String(a._id) });
    expect(res.status).toBe(200);
    expect(res.body.data.successful).toBe(2);
    expect(res.body.data.errors.map((e) => e.row)).toEqual([3, 4]);
    expect(String((await Product.findOne({ sku: 'N1' })).brand)).toBe(String(b._id));
    expect(String((await Product.findOne({ sku: 'N2' })).brand)).toBe(String(a._id));

    const noDefault = await upload([row({ SKU: 'N5', 'URL Slug': 'n-5' })]);
    expect(JSON.stringify(noDefault.body.data.errors)).toMatch(/you have several brands/);
  });
});
