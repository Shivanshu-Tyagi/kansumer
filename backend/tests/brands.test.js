const db = require('./helpers/db');
const Brand = require('../models/Brand');
const brandController = require('../controllers/brandController');
const { createSeller, createAdmin, createBrand } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
afterAll(() => db.disconnect());

// brandController handlers are exercised directly (not through supertest)
// since they only depend on req.params/req.body/req.user — matches how
// this suite already tests service-level logic without spinning up HTTP.
const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('Phase A: Verified vs Curated', () => {
  it('rejects curating a brand that is not verified', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, { verificationStatus: 'pending' });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { isCurated: true }, user: admin };
    const res = mockRes();
    await brandController.setCuration(req, res, (e) => { throw e; });

    expect(res.status).toHaveBeenCalledWith(400);
    const stillBrand = await Brand.findById(brand._id);
    expect(stillBrand.isCurated).toBe(false);
  });

  it('curates a verified, active brand and stores the note', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, { verificationStatus: 'verified', isActive: true });
    const admin = await createAdmin();

    const req = {
      params: { id: brand._id.toString() },
      body: { isCurated: true, curationNote: 'Great craftsmanship.' },
      user: admin,
    };
    const res = mockRes();
    await brandController.setCuration(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.isCurated).toBe(true);
    expect(updated.curationNote).toBe('Great craftsmanship.');
  });

  it('clears isCurated when a curated brand is rejected on re-review', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, {
      verificationStatus: 'verified',
      isActive: true,
      isCurated: true,
      curationNote: 'Loved it',
    });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { status: 'rejected', reason: 'Docs expired' }, user: admin };
    const res = mockRes();
    await brandController.reviewBrand(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.verificationStatus).toBe('rejected');
    expect(updated.isCurated).toBe(false);
  });

  it('clears isCurated when a curated brand is suspended (isActive: false)', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, {
      verificationStatus: 'verified',
      isActive: true,
      isCurated: true,
    });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { isActive: false }, user: admin };
    const res = mockRes();
    await brandController.updateBrand(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.isActive).toBe(false);
    expect(updated.isCurated).toBe(false);
  });

  it('leaves isCurated untouched when reviewBrand approves an already-pending brand', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, { verificationStatus: 'pending', isCurated: false });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { status: 'verified' }, user: admin };
    const res = mockRes();
    await brandController.reviewBrand(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.verificationStatus).toBe('verified');
    expect(updated.isCurated).toBe(false);
  });
});

describe('Phase D: Brand Spotlight', () => {
  it('rejects spotlighting a verified-but-not-curated brand', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, { verificationStatus: 'verified', isActive: true, isCurated: false });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { isSpotlighted: true }, user: admin };
    const res = mockRes();
    await brandController.setSpotlight(req, res, (e) => { throw e; });

    expect(res.status).toHaveBeenCalledWith(400);
    const stillBrand = await Brand.findById(brand._id);
    expect(stillBrand.isSpotlighted).toBe(false);
  });

  it('spotlights a verified, active, curated brand with headline and note', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, {
      verificationStatus: 'verified', isActive: true, isCurated: true,
    });
    const admin = await createAdmin();

    const req = {
      params: { id: brand._id.toString() },
      body: { isSpotlighted: true, spotlightHeadline: 'Meet Test Brand', spotlightNote: 'Why it matters.' },
      user: admin,
    };
    const res = mockRes();
    await brandController.setSpotlight(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.isSpotlighted).toBe(true);
    expect(updated.spotlightHeadline).toBe('Meet Test Brand');
    expect(updated.spotlightNote).toBe('Why it matters.');
  });

  it('un-spotlights the previously spotlighted brand when a new one is spotlighted (single-active invariant)', async () => {
    const sellerA = await createSeller();
    const sellerB = await createSeller();
    const brandA = await createBrand(sellerA._id, {
      verificationStatus: 'verified', isActive: true, isCurated: true, isSpotlighted: true,
    });
    const brandB = await createBrand(sellerB._id, {
      verificationStatus: 'verified', isActive: true, isCurated: true,
    });
    const admin = await createAdmin();

    const req = { params: { id: brandB._id.toString() }, body: { isSpotlighted: true }, user: admin };
    const res = mockRes();
    await brandController.setSpotlight(req, res, (e) => { throw e; });

    const updatedA = await Brand.findById(brandA._id);
    const updatedB = await Brand.findById(brandB._id);
    expect(updatedA.isSpotlighted).toBe(false);
    expect(updatedB.isSpotlighted).toBe(true);
  });

  it('clears isSpotlighted when a spotlighted brand is un-curated', async () => {
    const seller = await createSeller();
    const brand = await createBrand(seller._id, {
      verificationStatus: 'verified', isActive: true, isCurated: true, isSpotlighted: true,
    });
    const admin = await createAdmin();

    const req = { params: { id: brand._id.toString() }, body: { isCurated: false }, user: admin };
    const res = mockRes();
    await brandController.setCuration(req, res, (e) => { throw e; });

    const updated = await Brand.findById(brand._id);
    expect(updated.isCurated).toBe(false);
    expect(updated.isSpotlighted).toBe(false);
  });

  it('GET /brands/spotlight-equivalent (getSpotlightBrand) returns null when nothing is spotlighted', async () => {
    const req = { query: {} };
    const res = mockRes();
    await brandController.getSpotlightBrand(req, res, (e) => { throw e; });

    expect(res.json).toHaveBeenCalledWith({ success: true, data: null });
  });
});
