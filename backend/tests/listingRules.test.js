const request = require('./helpers/request');
const XLSX = require('xlsx');
const app = require('../index');
const db = require('./helpers/db');
const { createSeller, createBrand, createProduct, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const CATEGORY = 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes';
const good = (over = {}) => ({
  title: 'Handwoven cotton rug', shortDescription: 'A soft handwoven rug for living rooms.',
  longDescription: 'Handwoven from 100% cotton in a 120 x 180 cm size. Machine washable, colour-fast and easy to care for.',
  category: CATEGORY, sku: 'RUG-1', slug: 'rug-1', price: 1500, compareAtPrice: 2000, images: ['product-rug.jpg'], dispatchTimeDays: 2, returnWindowDays: 7, stock: 5, ...over,
});
const setup = async () => {
  const seller = await createSeller();
  const brand = await createBrand(seller._id);
  return { seller, brand, t: tokenFor(seller) };
};
const text = (res) => JSON.stringify(res.body);
const create = (t, body) => request(app).post('/api/products').set(auth(t)).send(body);

describe('honest listings — creating a product', () => {
  it('accepts a complete, honest listing', async () => {
    const { t } = await setup();
    const res = await create(t, good());
    expect(res.status).toBe(201);
    expect(res.body.data.compareAtPrice).toBe(2000);
  });

  it('requires an MRP, and rejects a missing, zero or non-numeric one', async () => {
    const { t } = await setup();
    const { compareAtPrice, ...noMrp } = good();
    for (const body of [noMrp, good({ compareAtPrice: 0 }), good({ compareAtPrice: '' }), good({ compareAtPrice: null })]) {
      const res = await create(t, { ...body, sku: `S${Math.random().toString(36).slice(2, 8)}`, slug: `s-${Math.random().toString(36).slice(2, 8)}` });
      expect(res.status).toBe(400);
      expect(text(res)).toMatch(/MRP/);
    }
  });

  it('rejects a selling price above the MRP, a zero price, and a discount over 90%', async () => {
    const { t } = await setup();
    const above = await create(t, good({ price: 2500, compareAtPrice: 2000 }));
    expect(above.status).toBe(400);
    expect(text(above)).toMatch(/can.t be higher than the MRP/);

    const zero = await create(t, good({ sku: 'Z1', slug: 'z1', price: 0 }));
    expect(zero.status).toBe(400);

    const huge = await create(t, good({ sku: 'H1', slug: 'h1', price: 100, compareAtPrice: 5000 }));
    expect(huge.status).toBe(400);
    expect(text(huge)).toMatch(/more than 90% off/);

    // exactly equal is fine (no discount), and 90% is the boundary that still passes
    expect((await create(t, good({ sku: 'E1', slug: 'e1', price: 2000, compareAtPrice: 2000 }))).status).toBe(201);
    expect((await create(t, good({ sku: 'E2', slug: 'e2', price: 200, compareAtPrice: 2000 }))).status).toBe(201);
  });

  it('checks every variant price against the MRP', async () => {
    const { t } = await setup();
    const variants = (high) => [
      { sku: 'V-S', optionValues: { Size: 'S' }, price: 1000, stock: 2 },
      { sku: 'V-M', optionValues: { Size: 'M' }, price: high, stock: 2 },
    ];
    const opt = [{ name: 'Size', values: ['S', 'M'] }];
    const bad = await create(t, good({ sku: 'VAR1', slug: 'var1', price: 1000, stock: 4, options: opt, variants: variants(2600), compareAtPrice: 2000 }));
    expect(bad.status).toBe(400);
    expect(text(bad)).toMatch(/can.t be higher than the MRP/);
    expect((await create(t, good({ sku: 'VAR2', slug: 'var2', price: 1000, stock: 4, options: opt, variants: variants(1800), compareAtPrice: 2000 }))).status).toBe(201);
  });

  it('requires at least one photo', async () => {
    const { t } = await setup();
    const res = await create(t, good({ images: [] }));
    expect(res.status).toBe(400);
    expect(text(res)).toMatch(/at least one photo/);
  });

  it('rejects shouting, promo claims, repeated punctuation and thin descriptions — but not legitimate product words', async () => {
    const { t } = await setup();
    let n = 0;
    const attempt = (over) => create(t, good({ sku: `T${++n}`, slug: `t-${n}`, ...over }));
    for (const title of ['AMAZING COTTON RUG FOR HOME', 'Cotton rug 50% off today', 'Best price cotton rug', 'Cotton rug!!!', '12345', 'Rug']) {
      const res = await attempt({ title });
      expect(res.status).toBe(400);
      expect(text(res)).toMatch(/title/i);
    }
    expect((await attempt({ shortDescription: 'Nice rug' })).status).toBe(400);
    expect((await attempt({ longDescription: 'Very nice rug indeed.' })).status).toBe(400);
    // legitimate words that a naive filter would catch
    expect((await attempt({ title: 'Sugar-free oat granola bar' })).status).toBe(201);
    expect((await attempt({ title: 'BPA free steel bottle 750 ml' })).status).toBe(201);
    expect((await attempt({ title: 'Cotton rug (120 x 180 cm)' })).status).toBe(201);
  });

  it('tells the seller every problem at once, with the field it belongs to', async () => {
    const { t } = await setup();
    const res = await create(t, good({ title: 'SALE SALE SALE RUG', compareAtPrice: 100, price: 900, images: [] }));
    expect(res.status).toBe(400);
    const msg = text(res);
    expect(msg).toMatch(/capitals|price claims/);
    expect(msg).toMatch(/higher than the MRP/);
    expect(msg).toMatch(/photo/);
  });
});

describe('listing URLs', () => {
  it('quietly makes a generated slug unique, but still refuses an explicitly chosen one that is taken', async () => {
    const { t } = await setup();
    const { slug, ...noSlug } = good();
    const a = await create(t, { ...noSlug, sku: 'SL-1' });
    const b = await create(t, { ...noSlug, sku: 'SL-2' }); // same title again
    const c = await create(t, { ...noSlug, sku: 'SL-3' });
    expect([a.status, b.status, c.status]).toEqual([201, 201, 201]);
    expect([a.body.data.slug, b.body.data.slug, c.body.data.slug]).toEqual(['handwoven-cotton-rug', 'handwoven-cotton-rug-2', 'handwoven-cotton-rug-3']);
    const clash = await create(t, { ...noSlug, sku: 'SL-4', slug: 'handwoven-cotton-rug' });
    expect(clash.status).toBe(400);
    expect(text(clash)).toMatch(/slug already exists/);
  });
});

describe('honest listings — editing a product', () => {
  it('still lets a seller pause a listing, fix stock, or change unrelated fields on an old product that has no MRP', async () => {
    const { seller, brand, t } = await setup();
    const legacy = await createProduct({ seller, brand, price: 800, stock: 10, title: 'Legacy product', shortDescription: 'old', longDescription: 'old' });
    const put = (data) => request(app).put(`/api/products/${legacy._id}`).set(auth(t)).send(data);
    expect((await put({ isActive: false })).status).toBe(200);
    expect((await put({ stock: 25 })).status).toBe(200);
    expect((await put({ lowStockThreshold: 3 })).status).toBe(200);
    expect((await put({ price: 800 })).status).toBe(200); // unchanged price is not a pricing change
  });

  it('requires an MRP the moment the price or MRP is touched, and keeps price ≤ MRP', async () => {
    const { seller, brand, t } = await setup();
    const legacy = await createProduct({ seller, brand, price: 800 });
    const put = (data) => request(app).put(`/api/products/${legacy._id}`).set(auth(t)).send(data);
    expect(text(await put({ price: 700 }))).toMatch(/MRP is required/); // changing price on a product with no MRP
    expect((await put({ price: 700, compareAtPrice: 900 })).status).toBe(200);
    const above = await put({ price: 1200 }); // now an MRP (900) exists
    expect(above.status).toBe(400);
    expect(text(above)).toMatch(/higher than the MRP/);
    expect((await put({ compareAtPrice: 650 })).status).toBe(400); // MRP below the current price (700)
    expect((await put({ compareAtPrice: 0 })).status).toBe(400);
  });

  it('applies the title/description rules only when they are edited, and blocks removing every photo', async () => {
    const { seller, brand, t } = await setup();
    const p = await createProduct({ seller, brand, price: 500, compareAtPrice: 700, images: ['product-a.jpg'], title: 'Okay product', shortDescription: 'old', longDescription: 'old' });
    const put = (data) => request(app).put(`/api/products/${p._id}`).set(auth(t)).send(data);
    expect((await put({ stock: 3 })).status).toBe(200); // old thin text is left alone
    expect((await put({ title: 'HUGE SALE ON THIS PRODUCT' })).status).toBe(400);
    expect((await put({ shortDescription: 'tiny' })).status).toBe(400);
    expect((await put({ images: [] })).status).toBe(400);
    expect((await put({ images: ['product-b.jpg'] })).status).toBe(200);
  });
});

describe('honest listings — bulk import', () => {
  const HEADERS = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug'];
  const row = (o) => ({
    Title: 'Cotton rug large', 'Short Description': 'A soft handwoven rug for living rooms.', 'Long Description': 'Handwoven from cotton in a large size, machine washable and colour-fast.',
    Category: 'Automotive, Car & Accessories', Subcategory: '', SKU: 'B1', Price: 100, 'Compare At Price': 150, Cost: 0, Stock: 5, Weight: 0, 'Weight Unit': 'kg', 'Meta Title': '', 'Meta Description': '', 'URL Slug': '', ...o,
  });
  const csv = (rows) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: HEADERS }), 'P');
    return XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
  };

  it('flags rows with no MRP, price above MRP or a thin description, by row number', async () => {
    const { t } = await setup();
    const res = await request(app).post('/api/products/upload').set(auth(t)).attach('file', csv([
      row({ SKU: 'OK1', 'URL Slug': 'ok-1' }),
      row({ SKU: 'NOMRP', 'URL Slug': 'no-mrp', 'Compare At Price': 0 }),
      row({ SKU: 'ABOVE', 'URL Slug': 'above', Price: 300, 'Compare At Price': 150 }),
      row({ SKU: 'THIN', 'URL Slug': 'thin', 'Short Description': 'short' }),
    ]), { filename: 'p.csv', contentType: 'text/csv' });
    expect(res.status).toBe(200);
    expect(res.body.data.successful).toBe(1);
    expect(res.body.data.errors.map((e) => e.row)).toEqual([2, 3, 4]);
    const all = JSON.stringify(res.body.data.errors);
    expect(all).toMatch(/MRP is required/);
    expect(all).toMatch(/higher than the MRP/);
    expect(all).toMatch(/summary needs at least/);
  });
});
