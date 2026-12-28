const request = require('./helpers/request');
const app = require('../index');
const db = require('./helpers/db');
const productService = require('../services/productService');
const { createSeller, createAdmin, createBrand, createProduct, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('productService.getProducts sorting', () => {
  it('sorts by price ascending/descending (Phase F1 regression: sortBy was previously restricted to a set that excluded the values the frontend actually needs)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const cheap = await createProduct({ seller, brand, title: 'Cheap', price: 100 });
    const mid = await createProduct({ seller, brand, title: 'Mid', price: 500 });
    const expensive = await createProduct({ seller, brand, title: 'Expensive', price: 900 });

    const asc = await productService.getProducts({ sortBy: 'price', sortOrder: 'asc' });
    expect(asc.products.map((p) => String(p._id))).toEqual(
      [cheap, mid, expensive].map((p) => String(p._id))
    );

    const desc = await productService.getProducts({ sortBy: 'price', sortOrder: 'desc' });
    expect(desc.products.map((p) => String(p._id))).toEqual(
      [expensive, mid, cheap].map((p) => String(p._id))
    );
  });

  it('sorts by rating descending (Phase F1 regression: "rating" was not in the SORTABLE allowlist, so choosing "Highest Rated" silently fell back to createdAt)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const lowRated = await createProduct({ seller, brand, title: 'Low rated', rating: 2, reviewCount: 1 });
    const highRated = await createProduct({ seller, brand, title: 'High rated', rating: 5, reviewCount: 1 });

    const result = await productService.getProducts({ sortBy: 'rating', sortOrder: 'desc' });
    expect(result.products.map((p) => String(p._id))).toEqual(
      [highRated, lowRated].map((p) => String(p._id))
    );
  });
});

describe('productService.getProducts search (Phase F2)', () => {
  it('finds a product by a word that only appears in its longDescription, not just title/sku', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const distinctiveWord = 'zorbleflax';
    const match = await createProduct({
      seller,
      brand,
      title: 'Ordinary Widget',
      longDescription: `This widget is made from ${distinctiveWord} fiber, a rare material.`,
    });
    await createProduct({ seller, brand, title: 'Another Ordinary Widget' });

    const result = await productService.getProducts({ search: distinctiveWord });
    expect(result.products.map((p) => String(p._id))).toEqual([String(match._id)]);
  });

  it('finds a product by a word that only appears in its shortDescription', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const distinctiveWord = 'quixotron';
    const match = await createProduct({
      seller,
      brand,
      title: 'Plain Gadget',
      shortDescription: `A gadget featuring ${distinctiveWord} technology.`,
    });

    const result = await productService.getProducts({ search: distinctiveWord });
    expect(result.products.map((p) => String(p._id))).toEqual([String(match._id)]);
  });

  it('still matches by title and sku as before', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const bySku = await createProduct({ seller, brand, sku: 'UNIQUE-SKU-999' });

    const result = await productService.getProducts({ search: 'UNIQUE-SKU-999' });
    expect(result.products.map((p) => String(p._id))).toEqual([String(bySku._id)]);
  });
});

describe('PUT /api/products/:id — Editor\'s Pick is admin-only (Phase C)', () => {
  it('silently ignores isEditorsPick/editorsNote from a seller-submitted update', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const token = tokenFor(seller);

    const res = await request(app)
      .put(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isEditorsPick: true, editorsNote: 'I picked myself!' });

    expect(res.status).toBe(200);
    expect(res.body.data.isEditorsPick).toBe(false);
    expect(res.body.data.editorsNote).toBeFalsy();
  });

  it('lets an admin set isEditorsPick and editorsNote', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const admin = await createAdmin();
    const token = tokenFor(admin, 'admin');

    const res = await request(app)
      .put(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isEditorsPick: true, editorsNote: 'Real craftsmanship, locally made.' });

    expect(res.status).toBe(200);
    expect(res.body.data.isEditorsPick).toBe(true);
    expect(res.body.data.editorsNote).toBe('Real craftsmanship, locally made.');
  });
});

// Moderation gap: reject only ever set `status`, and neither the public
// listing nor cart/checkout ever read it, so a rejected product stayed
// listed and buyable.
describe('rejected products are not publicly listed or purchasable', () => {
  const cartService = require('../services/cartService');
  const { createCustomer } = require('./helpers/factories');

  it('hides a rejected product from the public listing but not from staff or its seller', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const live = await createProduct({ seller, brand, title: 'Live' });
    const rejected = await createProduct({ seller, brand, title: 'Rejected', status: 'rejected' });

    const pub = await productService.getProducts({});
    expect(pub.products.map((p) => String(p._id))).toEqual([String(live._id)]);

    const staff = await productService.getProducts({}, null, { isStaff: true });
    expect(staff.products.map((p) => String(p._id)).sort()).toEqual([String(live._id), String(rejected._id)].sort());

    const own = await productService.getProducts({}, seller._id);
    expect(own.products).toHaveLength(2);
  });

  it('refuses to add a rejected product to the cart', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const rejected = await createProduct({ seller, brand, status: 'rejected' });
    const customer = await createCustomer();

    await expect(cartService.addToCart(customer._id, rejected._id, 1)).rejects.toThrow('Product is not available');
  });
});

describe('product moderation', () => {
  it('requires a reason to reject, stores it, and clears it on re-approval', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand });
    const admin = await createAdmin();
    const token = tokenFor(admin, 'admin');

    const noReason = await request(app).patch(`/api/products/${product._id}/status`)
      .set('Authorization', `Bearer ${token}`).send({ status: 'rejected' });
    expect(noReason.status).toBe(400);

    const rejected = await request(app).patch(`/api/products/${product._id}/status`)
      .set('Authorization', `Bearer ${token}`).send({ status: 'rejected', reason: 'Images violate policy' });
    expect(rejected.body.data.rejectionReason).toBe('Images violate policy');

    const approved = await request(app).patch(`/api/products/${product._id}/status`)
      .set('Authorization', `Bearer ${token}`).send({ status: 'approved' });
    expect(approved.body.data.rejectionReason).toBeUndefined();
  });

  it('does not let a seller re-approve their own rejected product', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const product = await createProduct({ seller, brand, status: 'rejected' });

    await request(app).put(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${tokenFor(seller)}`).send({ status: 'approved', title: 'Edited' });

    const Product = require('../models/Product');
    const fresh = await Product.findById(product._id);
    expect(fresh.status).toBe('rejected');
  });
});

describe('GET /api/products/facets', () => {
  it('counts approved products per category and brand, ignoring its own dimension', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    await createProduct({ seller, brand, category: 'Books', price: 100 });
    await createProduct({ seller, brand, category: 'Books', price: 200 });
    await createProduct({ seller, brand, category: 'Toys', price: 300 });
    await createProduct({ seller, brand, category: 'Toys', status: 'rejected' });

    const all = await request(app).get('/api/products/facets');
    expect(all.status).toBe(200);
    const counts = Object.fromEntries(all.body.data.categories.map((c) => [c.category, c.count]));
    expect(counts).toEqual({ Books: 2, Toys: 1 }); // rejected product not counted

    // selecting a category keeps the full category list, narrows brand counts
    const filtered = await request(app).get('/api/products/facets').query({ category: 'Books' });
    expect(filtered.body.data.categories).toHaveLength(2);
    expect(filtered.body.data.brands[0].count).toBe(2);

    const priced = await request(app).get('/api/products/facets').query({ maxPrice: 150 });
    expect(priced.body.data.categories).toEqual([{ category: 'Books', count: 1 }]);
  });
});
