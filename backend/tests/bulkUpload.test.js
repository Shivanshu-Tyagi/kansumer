const request = require('./helpers/request');
const XLSX = require('xlsx');
const app = require('../index');
const db = require('./helpers/db');
const Product = require('../models/Product');
const { createSeller, createBrand, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

const HEADERS = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug'];
const row = (o) => ({ Title: 'Item', 'Short Description': 'A sturdy everyday item for daily use.', 'Long Description': 'A sturdy everyday item made from quality materials, with clear sizing and care details for buyers.', Category: 'Automotive, Car & Accessories', Subcategory: '', SKU: 'A1', Price: 100, 'Compare At Price': 150, Cost: 0, Stock: 5, Weight: 0, 'Weight Unit': 'kg', 'Meta Title': '', 'Meta Description': '', 'URL Slug': '', ...o });
const csv = (rows) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: HEADERS }), 'Products');
  return XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
};

describe('POST /api/products/upload', () => {
  it('imports good rows and reports bad rows by number without failing the batch', async () => {
    const seller = await createSeller();
    await createBrand(seller._id);
    const buf = csv([
      row({ Title: 'Good one', SKU: 'GOOD1', 'URL Slug': 'good-one' }),
      row({ Title: 'Negative price', SKU: 'BAD1', 'URL Slug': 'bad-1', Price: -5 }),
      row({ Title: 'Bad category', SKU: 'BAD2', 'URL Slug': 'bad-2', Category: 'Made Up' }),
    ]);

    const res = await request(app).post('/api/products/upload')
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .attach('file', buf, { filename: 'p.csv', contentType: 'text/csv' });

    expect(res.status).toBe(200);
    expect(res.body.data.successful).toBe(1);
    expect(res.body.data.failed).toBe(2);
    expect(res.body.data.errors.map((e) => e.row)).toEqual([2, 3]);
    expect(await Product.countDocuments({ sku: 'GOOD1' })).toBe(1);
    expect(await Product.countDocuments({ sku: /^BAD/ })).toBe(0);
  });
});
