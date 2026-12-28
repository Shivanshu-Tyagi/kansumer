const request = require('./helpers/request');
const sharp = require('sharp');
const app = require('../index');
const db = require('./helpers/db');
const Brand = require('../models/Brand');
const { createSeller, createAdmin, createBrand, tokenFor } = require('./helpers/factories');

beforeAll(() => db.connect());
afterEach(() => db.clearDatabase());
// The upload tests write real files; remove the brand documents they leave behind
const fs = require('fs');
const path = require('path');
afterAll(async () => {
  const dir = path.join(__dirname, '../uploads/seller-docs');
  if (fs.existsSync(dir)) {
    fs.readdirSync(dir).filter((f) => /-(trademarkCertificate|authorisationLetter|purchaseInvoice|proofPhoto)-/.test(f)).forEach((f) => fs.unlinkSync(path.join(dir, f)));
  }
  await db.disconnect();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const DAY = 24 * 3600 * 1000;
const future = (days = 365) => new Date(Date.now() + days * DAY).toISOString();
const past = () => new Date(Date.now() - 5 * DAY).toISOString();
const pdf = () => Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const jpeg = () => sharp({ create: { width: 20, height: 20, channels: 3, background: '#ccc' } }).jpeg().toBuffer();

const setup = async () => {
  const seller = await createSeller();
  const admin = await createAdmin();
  const st = tokenFor(seller);
  const at = tokenFor(admin, 'admin');
  const create = async (body = {}) => (await request(app).post('/api/seller/brands').set(auth(st)).send({ name: 'Terra Loom', description: 'Handwoven home textiles', ...body })).body.data;
  const put = (id, body) => request(app).put(`/api/seller/brands/${id}`).set(auth(st)).send(body);
  const submit = (id) => request(app).post(`/api/seller/brands/${id}/submit`).set(auth(st));
  const upload = async (id, type, buf, filename = 'proof.pdf', contentType = 'application/pdf') =>
    request(app).post(`/api/seller/brands/${id}/documents`).set(auth(st)).field('type', type).attach('document', buf, { filename, contentType });
  const logo = async (id) => request(app).post(`/api/seller/brands/${id}/logo`).set(auth(st)).attach('image', await jpeg(), { filename: 'logo.jpg', contentType: 'image/jpeg' });
  return { seller, admin, st, at, create, put, submit, upload, logo };
};

// A fully filled in owner brand, ready to submit
const fillOwner = async (ctx, id) => {
  await ctx.logo(id);
  await ctx.put(id, { brandType: 'owner', legalOwnerName: 'Terra Loom Pvt Ltd', trademark: { status: 'registered', number: 'TM-123456', classNumber: 24, validUntil: future(2000) }, declaration: true });
  await ctx.upload(id, 'trademarkCertificate', pdf());
  await ctx.upload(id, 'proofPhoto', await jpeg(), 'p.jpg', 'image/jpeg');
};

describe('what a brand must have before it can be submitted', () => {
  it('starts as a draft and says exactly what is missing', async () => {
    const ctx = await setup();
    const brand = await ctx.create();
    expect(brand.verificationStatus).toBe('draft');
    const res = await ctx.submit(brand._id);
    expect(res.status).toBe(400);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['logo', 'brandType', 'proofPhotos', 'declaration']));
    expect(brand.missing.length).toBeGreaterThan(0); // the seller's screen can show the same list
  });

  it('asks an owner for trademark proof, and sends a complete one to admin', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    await ctx.logo(_id);
    await ctx.put(_id, { brandType: 'owner', legalOwnerName: 'Terra Loom Pvt Ltd', declaration: true });
    await ctx.upload(_id, 'proofPhoto', await jpeg(), 'p.jpg', 'image/jpeg');
    let res = await ctx.submit(_id);
    expect(res.body.errors.map((e) => e.field)).toContain('trademark.status');

    await ctx.put(_id, { trademark: { status: 'registered', number: 'TM-1', classNumber: 24, validUntil: future() } });
    res = await ctx.submit(_id);
    expect(res.body.errors.map((e) => e.field)).toContain('trademark.certificate');

    await ctx.upload(_id, 'trademarkCertificate', pdf());
    res = await ctx.submit(_id);
    expect(res.status).toBe(200);
    expect(res.body.data.verificationStatus).toBe('pending');
    expect((await Brand.findById(_id)).submittedAt).toBeInstanceOf(Date);
    expect((await ctx.submit(_id)).status).toBe(409); // already waiting
  });

  it('asks an authorised seller for the owner\'s letter, a valid date and an invoice, but not for a trademark', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create({ name: 'Big Brand' });
    await ctx.logo(_id);
    await ctx.put(_id, { brandType: 'authorised_reseller', declaration: true });
    await ctx.upload(_id, 'proofPhoto', await jpeg(), 'p.jpg', 'image/jpeg');
    let res = await ctx.submit(_id);
    expect(res.body.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['legalOwnerName', 'authorisation.letter', 'authorisation.validUntil', 'authorisation.purchaseInvoice']));
    expect(res.body.errors.map((e) => e.field)).not.toContain('trademark.status');

    await ctx.put(_id, { legalOwnerName: 'Big Brand Inc', authorisation: { validUntil: past() } });
    await ctx.upload(_id, 'authorisationLetter', pdf());
    await ctx.upload(_id, 'purchaseInvoice', pdf());
    res = await ctx.submit(_id);
    expect(res.body.errors.map((e) => e.field)).toEqual(['authorisation.validUntil']); // an expired letter does not count

    await ctx.put(_id, { authorisation: { validUntil: future(200) } });
    expect((await ctx.submit(_id)).status).toBe(200);
  });

  it('checks the formats it is given', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    const bad = async (body) => (await ctx.put(_id, body));
    expect((await bad({ website: 'not a url' })).status).toBe(400);
    expect((await bad({ trademark: { classNumber: 99 } })).status).toBe(400);
    expect((await bad({ trademark: { status: 'maybe' } })).status).toBe(400);
    expect((await bad({ contact: { email: 'nope' } })).status).toBe(400);
    expect((await bad({ brandType: 'wholesaler' })).status).toBe(400);
    expect((await bad({ socialLinks: [{ platform: 'x', url: 'javascript:alert(1)' }] })).status).toBe(400);
    expect((await bad({ website: 'https://terraloom.in', contact: { email: 'care@terraloom.in', phone: '+91 98765 43210' } })).status).toBe(200);
  });

  it('takes only PDFs and images as documents, and only the known document types', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    expect((await ctx.upload(_id, 'trademarkCertificate', Buffer.from('plain text'), 'x.txt', 'text/plain')).status).toBeGreaterThanOrEqual(400);
    expect((await ctx.upload(_id, 'gstCertificate', pdf())).status).toBe(400); // a KYC type, not a brand one
    expect((await ctx.upload(_id, 'trademarkCertificate', Buffer.from('not really a pdf'), 'x.pdf', 'application/pdf')).status).toBe(400);
    expect((await ctx.upload(_id, 'trademarkCertificate', pdf())).status).toBe(201);
  });

  it('allows at most five proof photos', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    const photo = await jpeg();
    for (let i = 0; i < 5; i++) expect((await ctx.upload(_id, 'proofPhoto', photo, 'p.jpg', 'image/jpeg')).status).toBe(201);
    expect((await ctx.upload(_id, 'proofPhoto', photo, 'p.jpg', 'image/jpeg')).status).toBe(409);
  });
});

describe('privacy of the proof', () => {
  it('never shows private brand details to customers, even for a verified brand', async () => {
    const ctx = await setup();
    const { _id, slug } = await ctx.create();
    await fillOwner(ctx, _id);
    await Brand.updateOne({ _id }, { verificationStatus: 'verified', isActive: true });
    for (const url of [`/api/brands/${slug}`, '/api/brands']) {
      const res = await request(app).get(url);
      const json = JSON.stringify(res.body);
      expect(json).not.toMatch(/TM-123456|trademark|authorisation|proofPhotos|legalOwnerName|declaration/);
    }
    expect(JSON.stringify((await request(app).get(`/api/brands/${slug}`)).body)).toMatch(/Terra Loom/);
  });

  it('shows the owner and admin their documents through signed links, and nobody else', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    await fillOwner(ctx, _id);
    const mine = (await request(app).get(`/api/seller/brands/${_id}`).set(auth(ctx.st))).body.data;
    expect(mine.trademark.certificate).toMatch(/^\/api\/seller\/documents\/.+\?t=/);
    const file = mine.trademark.certificate;
    expect((await request(app).get(file)).status).toBe(200); // the signed link works on its own
    const stranger = tokenFor(await createSeller());
    expect((await request(app).get(`/api/seller/brands/${_id}`).set(auth(stranger))).status).toBe(404);
    const bare = file.split('?')[0];
    expect((await request(app).get(bare)).status).toBe(401); // no token, no access
    expect((await request(app).get(bare).set(auth(stranger))).status).toBe(403);
    expect((await request(app).get(bare).set(auth(ctx.st))).status).toBe(200);
  });
});

describe('a verified brand', () => {
  const verified = async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    await fillOwner(ctx, _id);
    await ctx.submit(_id);
    await request(app).patch(`/api/brands/${_id}/review`).set(auth(ctx.at)).send({ status: 'verified' });
    return { ...ctx, id: _id };
  };

  it('stays verified for cosmetic edits, and goes back to review when its identity changes', async () => {
    const ctx = await verified();
    expect((await ctx.put(ctx.id, { description: 'A better description', contact: { email: 'care@terraloom.in' } })).body.data.verificationStatus).toBe('verified');
    const changed = await ctx.put(ctx.id, { trademark: { number: 'TM-999999' } });
    expect(changed.body.data.verificationStatus).toBe('under_review');
  });

  it('cannot lose a document it depends on, and a replaced certificate reopens review', async () => {
    const ctx = await verified();
    const del = await request(app).delete(`/api/seller/brands/${ctx.id}/documents/trademarkCertificate`).set(auth(ctx.st));
    expect(del.status).toBe(400);
    const replaced = await ctx.upload(ctx.id, 'trademarkCertificate', pdf());
    expect(replaced.body.data.verificationStatus).toBe('under_review');
  });

  it('cannot list products once an authorisation has expired', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create({ name: 'Licensed Co' });
    await Brand.updateOne({ _id }, { verificationStatus: 'verified', isActive: true, brandType: 'authorised_reseller', authorisation: { validUntil: new Date(Date.now() - DAY) } });
    const CATEGORY = 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes';
    const res = await request(app).post('/api/products').set(auth(ctx.st)).send({
      title: 'Handwoven cotton rug', shortDescription: 'A soft handwoven rug for living rooms.',
      longDescription: 'Handwoven from 100% cotton in a 120 x 180 cm size. Machine washable, colour-fast and easy to care for.',
      category: CATEGORY, sku: 'LIC-1', price: 1500, compareAtPrice: 2000, images: ['product-rug.jpg'], stock: 5, dispatchTimeDays: 2, returnWindowDays: 7,
    });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/authorisation .* has expired/);
  });
});

describe('admin review', () => {
  it('cannot review a draft, needs a reason to reject, and cannot verify an incomplete brand', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    const review = (body) => request(app).patch(`/api/brands/${_id}/review`).set(auth(ctx.at)).send(body);
    expect((await review({ status: 'verified' })).status).toBe(409); // still a draft

    await Brand.updateOne({ _id }, { verificationStatus: 'pending', brandType: 'owner' }); // submitted, but nothing attached
    expect((await review({ status: 'rejected' })).status).toBe(400);
    expect((await review({ status: 'verified' })).status).toBe(409);
    const rej = await review({ status: 'rejected', reason: 'Trademark number does not match' });
    expect(rej.body.data).toMatchObject({ verificationStatus: 'rejected', rejectionReason: 'Trademark number does not match' });
  });

  it('still verifies a brand made before the form existed', async () => {
    const ctx = await setup();
    const legacy = await createBrand(ctx.seller._id, { name: 'Old Brand', verificationStatus: 'pending' });
    const res = await request(app).patch(`/api/brands/${legacy._id}/review`).set(auth(ctx.at)).send({ status: 'verified' });
    expect(res.status).toBe(200);
  });

  it('lets a rejected brand be fixed and sent again', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    await fillOwner(ctx, _id);
    await ctx.submit(_id);
    await request(app).patch(`/api/brands/${_id}/review`).set(auth(ctx.at)).send({ status: 'rejected', reason: 'Photo does not show the brand' });
    const again = await ctx.submit(_id);
    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({ verificationStatus: 'pending' });
    expect(again.body.data.rejectionReason).toBeUndefined();
  });

  it('shows the reviewer everything, and who else holds the same name or trademark number', async () => {
    const ctx = await setup();
    const { _id } = await ctx.create();
    await fillOwner(ctx, _id);
    await ctx.submit(_id);
    const other = await createSeller({ businessName: 'Copycat Traders' });
    await createBrand(other._id, { name: 'terra loom', verificationStatus: 'verified' });
    const res = await request(app).get(`/api/brands/${_id}`).set(auth(ctx.at));
    expect(res.body.data).toMatchObject({ brandType: 'owner', legalOwnerName: 'Terra Loom Pvt Ltd' });
    expect(res.body.data.trademark).toMatchObject({ status: 'registered', number: 'TM-123456' });
    expect(res.body.data.trademark.certificate).toMatch(/\?t=/);
    expect(res.body.data.proofPhotos).toHaveLength(1);
    expect(res.body.data.conflicts).toEqual([expect.objectContaining({ seller: 'Copycat Traders', verificationStatus: 'verified' })]);
  });
});
