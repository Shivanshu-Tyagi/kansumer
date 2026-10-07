const db = require('./helpers/db');
const collectionService = require('../services/collectionService');
const Collection = require('../models/Collection');
const { createSeller, createBrand, createProduct } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

describe('collectionService', () => {
  it('resolves a rule-based product collection using the same filters as the real catalog (isFeatured)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const featured = await createProduct({ seller, brand, title: 'Featured One', isFeatured: true });
    await createProduct({ seller, brand, title: 'Not Featured', isFeatured: false });

    const collection = await collectionService.createCollection({
      name: 'Featured Picks',
      entityType: 'product',
      type: 'rule',
      rule: { isFeatured: true, limit: 8 },
    });

    const resolved = await collectionService.getCollection(collection._id, { resolve: true });
    expect(resolved.items.map((p) => String(p._id))).toEqual([String(featured._id)]);
  });

  it('resolves a rule-based product collection with sort:newest matching getNewArrivals ordering', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const older = await createProduct({ seller, brand, title: 'Older' });
    const newer = await createProduct({ seller, brand, title: 'Newer' });

    const collection = await collectionService.createCollection({
      name: 'New Arrivals',
      entityType: 'product',
      type: 'rule',
      rule: { sort: 'newest', limit: 8 },
    });

    const resolved = await collectionService.getCollection(collection._id, { resolve: true });
    expect(resolved.items.map((p) => String(p._id))).toEqual([String(newer._id), String(older._id)]);
  });

  it('resolves a rule-based brand collection (verified+active only, matching the public brand directory)', async () => {
    const sellerA = await createSeller();
    const sellerB = await createSeller();
    const verifiedBrand = await createBrand(sellerA._id, { name: 'Verified Co', verificationStatus: 'verified' });
    await createBrand(sellerB._id, { name: 'Pending Co', verificationStatus: 'pending' });

    const collection = await collectionService.createCollection({
      name: 'Featured Brands',
      entityType: 'brand',
      type: 'rule',
      rule: { limit: 8 },
    });

    const resolved = await collectionService.getCollection(collection._id, { resolve: true });
    expect(resolved.items.map((b) => String(b._id))).toEqual([String(verifiedBrand._id)]);
  });

  it('resolves a manual product collection to only its listed, still-active products, in no particular guaranteed order', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id);
    const included = await createProduct({ seller, brand, title: 'Included' });
    const excluded = await createProduct({ seller, brand, title: 'Excluded' });

    const collection = await collectionService.createCollection({
      name: 'Hand Picked',
      entityType: 'product',
      type: 'manual',
      products: [included._id],
    });

    const resolved = await collectionService.getCollection(collection._id, { resolve: true });
    const ids = resolved.items.map((p) => String(p._id));
    expect(ids).toContain(String(included._id));
    expect(ids).not.toContain(String(excluded._id));
  });

  it('getActiveCollections respects isActive and the start/end date window', async () => {
    const now = Date.now();
    await collectionService.createCollection({ name: 'Inactive', isActive: false });
    await collectionService.createCollection({ name: 'Not Yet Started', startDate: new Date(now + 86400000) });
    await collectionService.createCollection({ name: 'Already Ended', endDate: new Date(now - 86400000) });
    const live = await collectionService.createCollection({ name: 'Currently Live' });

    const active = await collectionService.getActiveCollections();
    expect(active.map((c) => c.name)).toEqual(['Currently Live']);
    expect(String(active[0]._id)).toBe(String(live._id));
  });

  it('getActiveCollections respects displayOrder', async () => {
    const second = await collectionService.createCollection({ name: 'Second', displayOrder: 2 });
    const first = await collectionService.createCollection({ name: 'First', displayOrder: 1 });

    const active = await collectionService.getActiveCollections();
    expect(active.map((c) => String(c._id))).toEqual([String(first._id), String(second._id)]);
  });

  it('reorderCollections stamps sequential displayOrder from the given id order', async () => {
    const a = await collectionService.createCollection({ name: 'A', displayOrder: 5 });
    const b = await collectionService.createCollection({ name: 'B', displayOrder: 1 });

    await collectionService.reorderCollections([String(b._id), String(a._id)]);

    const updatedB = await Collection.findById(b._id);
    const updatedA = await Collection.findById(a._id);
    expect(updatedB.displayOrder).toBe(0);
    expect(updatedA.displayOrder).toBe(1);
  });
});
