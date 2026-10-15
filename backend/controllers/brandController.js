const mongoose = require('mongoose');
const Brand = require('../models/Brand');
const Product = require('../models/Product');
const User = require('../models/User');
const { createSlug, escapeRegex } = require('../utils/helpers');
const { signDocumentUrl } = require('../utils/documentUrls');
const { removeStoredDocument } = require('../middleware/documentUpload');
const storageService = require('../services/storageService');
const { missingForSubmission, blockReason, HTTP_URL, EMAIL, PHONE } = require('../utils/brandRequirements');

const isAdminActor = (req) => req.userType === 'admin' || req.userType === 'superadmin';

/**
 * GET /api/brands
 * Public: verified + active brands only (the directory customers browse).
 * Admin: every brand, optionally narrowed with ?status=pending|under_review|verified|rejected.
 */
const getBrands = async (req, res, next) => {
  try {
    const filter = {};
    if (isAdminActor(req)) {
      if (req.query.status) filter.verificationStatus = req.query.status;
    } else {
      filter.verificationStatus = 'verified';
      filter.isActive = true;
    }

    const brands = await Brand.find(filter).sort({ name: 1 });
    if (!isAdminActor(req)) return res.json({ success: true, data: brands });

    // Admin also sees who owns each brand, and how many brands that seller runs
    const sellerIds = [...new Set(brands.map((b) => String(b.seller)))];
    const [owners, counts] = await Promise.all([
      User.find({ _id: { $in: sellerIds } }).select('name businessName email').lean(),
      Brand.aggregate([{ $match: { seller: { $in: sellerIds.map((id) => new mongoose.Types.ObjectId(id)) } } }, { $group: { _id: '$seller', n: { $sum: 1 } } }]),
    ]);
    const ownerById = new Map(owners.map((o) => [String(o._id), o]));
    const countById = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({
      success: true,
      data: brands.map((b) => ({ ...b.toJSON(), owner: { ...(ownerById.get(String(b.seller)) || {}), brandCount: countById.get(String(b.seller)) || 1 } })),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/brands/:idOrSlug
 * Public storefront lookup by slug, or admin lookup by id — either works
 * from one route so the public brand page URL can stay slug-based.
 */
const getBrand = async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    const query = mongoose.isValidObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
    const admin = isAdminActor(req);
    // Private proof (trademark, authorisation, photos...) is only ever loaded for an admin
    const brand = await (admin ? Brand.findOne(query).select(Brand.PRIVATE_FIELDS) : Brand.findOne(query));

    if (!brand) {
      return res.status(404).json({ success: false, message: 'Brand not found' });
    }
    if (!admin && (brand.verificationStatus !== 'verified' || !brand.isActive)) {
      return res.status(404).json({ success: false, message: 'Brand not found' });
    }
    if (!admin) return res.json({ success: true, data: brand });

    // Reviewers need to know if someone else already holds this name or trademark
    const tmNumber = brand.trademark && brand.trademark.number;
    const others = await Brand.find({
      _id: { $ne: brand._id },
      seller: { $ne: brand.seller },
      $or: [
        { name: { $regex: `^${escapeRegex(brand.name.trim())}$`, $options: 'i' } },
        ...(tmNumber ? [{ 'trademark.number': tmNumber }] : []),
      ],
    }).select('name verificationStatus brandType seller').lean();
    const owners = await User.find({ _id: { $in: others.map((o) => o.seller) } }).select('name businessName').lean();
    const ownerOf = new Map(owners.map((o) => [String(o._id), o.businessName || o.name]));
    const conflicts = others.map((o) => ({ brandId: o._id, name: o.name, seller: ownerOf.get(String(o.seller)) || 'Another seller', verificationStatus: o.verificationStatus, brandType: o.brandType }));
    res.json({ success: true, data: presentBrand(brand, { conflicts }) });
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------------------------------------ */
/* The seller's own brands. A seller can run several (see             */
/* Brand.MAX_BRANDS_PER_SELLER); each is verified on its own.          */
/*                                                                     */
/* A brand is built up as a draft (identity, how the seller relates to */
/* it, trademark or authorisation proof, photos, declaration) and then */
/* submitted; see utils/brandRequirements.js for what "complete" means.*/
/* ------------------------------------------------------------------ */

const sellerSuffix = (req) => req.user._id.toString().slice(-5);

/** A slug that is free across all brands (the storefront URL), falling back to a seller-specific one. */
const freeSlug = async (name, req, exceptId) => {
  const slug = createSlug(name);
  const taken = await Brand.findOne({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) });
  if (!taken) return slug;
  for (let n = 2; n < 50; n += 1) {
    const candidate = `${slug}-${sellerSuffix(req)}${n > 2 ? `-${n}` : ''}`;
    if (!(await Brand.findOne({ slug: candidate, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }))) return candidate;
  }
  return `${slug}-${Date.now().toString(36)}`;
};

/** The seller's brands must have different names (ignoring capitals): two "Terra Loom" entries would only confuse them. */
const nameTakenBySeller = (sellerId, name, exceptId) =>
  Brand.findOne({
    seller: sellerId,
    name: { $regex: `^${escapeRegex(name.trim())}$`, $options: 'i' },
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  });

const fail = (res, status, message, extra = {}) => res.status(status).json({ success: false, message, ...extra });

const ownBrand = (req, id) =>
  mongoose.isValidObjectId(id) ? Brand.findOne({ _id: id, seller: req.user._id }).select(Brand.PRIVATE_FIELDS) : null;

/** A brand as the seller or admin sees it: private documents get short-lived signed links. */
const presentBrand = (brand, extra = {}) => {
  const b = brand.toObject ? brand.toObject() : { ...brand };
  const sign = signDocumentUrl;
  if (b.trademark && b.trademark.certificate) b.trademark = { ...b.trademark, certificate: sign(b.trademark.certificate) };
  if (b.authorisation) {
    b.authorisation = { ...b.authorisation, letter: sign(b.authorisation.letter), purchaseInvoice: sign(b.authorisation.purchaseInvoice) };
  }
  b.proofPhotos = (b.proofPhotos || []).map((u) => ({ url: sign(u), file: u }));
  b.blockReason = blockReason(brand);
  b.missing = ['draft', 'rejected'].includes(b.verificationStatus) ? missingForSubmission(brand) : [];
  return { ...b, ...extra };
};

const isDate = (v) => !Number.isNaN(new Date(v).getTime());

/**
 * Validates and applies whatever the request sent; fields it leaves out are untouched.
 * Returns the problems found, as [{ field, message }].
 */
const applyInput = (brand, body, req) => {
  const problems = [];
  const bad = (field, message) => problems.push({ field, message });
  const text = (field, max, label) => {
    if (body[field] === undefined) return;
    const v = String(body[field] ?? '').trim();
    if (v.length > max) return bad(field, `${label} can be at most ${max} characters`);
    brand[field] = v;
  };
  text('description', 400, 'The description');
  text('story', 5000, 'The story');
  text('category', 80, 'The category');
  text('legalOwnerName', 150, 'The owner name');
  if (body.country !== undefined) brand.country = String(body.country).trim().slice(0, 60) || 'India';
  if (body.website !== undefined) {
    const v = String(body.website || '').trim();
    if (v && !HTTP_URL.test(v)) bad('website', 'The website must start with http:// or https://');
    else brand.website = v;
  }
  if (body.socialLinks !== undefined) {
    const links = Array.isArray(body.socialLinks) ? body.socialLinks : [];
    if (links.length > 8) bad('socialLinks', 'Add at most 8 social links');
    else if (links.some((l) => l.url && !HTTP_URL.test(String(l.url).trim()))) bad('socialLinks', 'Each social link must start with http:// or https://');
    else brand.socialLinks = links.map((l) => ({ platform: String(l.platform || '').trim(), url: String(l.url || '').trim() }));
  }
  if (body.brandType !== undefined) {
    if (!Brand.BRAND_TYPES.includes(body.brandType)) bad('brandType', 'Choose how you relate to the brand');
    else brand.brandType = body.brandType;
  }

  if (body.trademark !== undefined) {
    const t = body.trademark || {};
    const next = { ...(brand.trademark ? brand.trademark.toObject?.() || brand.trademark : {}) };
    if (t.status !== undefined) {
      if (!Brand.TRADEMARK_STATUSES.includes(t.status)) bad('trademark.status', 'Choose a trademark status');
      else next.status = t.status;
    }
    if (t.number !== undefined) next.number = String(t.number).trim().slice(0, 40);
    if (t.classNumber !== undefined) {
      const n = Number(t.classNumber);
      if (t.classNumber === '' || t.classNumber === null) next.classNumber = undefined;
      else if (!Number.isInteger(n) || n < 1 || n > 45) bad('trademark.classNumber', 'The trademark class is a number from 1 to 45');
      else next.classNumber = n;
    }
    ['filedOn', 'validUntil'].forEach((k) => {
      if (t[k] === undefined) return;
      if (!t[k]) next[k] = undefined;
      else if (!isDate(t[k])) bad(`trademark.${k}`, 'Enter a valid date');
      else next[k] = new Date(t[k]);
    });
    brand.trademark = next;
  }
  if (body.authorisation !== undefined) {
    const a = body.authorisation || {};
    const next = { ...(brand.authorisation ? brand.authorisation.toObject?.() || brand.authorisation : {}) };
    if (a.validUntil !== undefined) {
      if (!a.validUntil) next.validUntil = undefined;
      else if (!isDate(a.validUntil)) bad('authorisation.validUntil', 'Enter a valid date');
      else next.validUntil = new Date(a.validUntil);
    }
    brand.authorisation = next;
  }
  if (body.contact !== undefined) {
    const c = body.contact || {};
    const email = String(c.email || '').trim();
    const phone = String(c.phone || '').trim();
    if (email && !EMAIL.test(email)) bad('contact.email', 'Enter a valid email address');
    if (phone && !PHONE.test(phone)) bad('contact.phone', 'Enter a valid phone number');
    brand.contact = { email, phone };
  }
  if (body.declaration === true && !(brand.declaration && brand.declaration.acceptedAt)) {
    brand.declaration = { acceptedAt: new Date(), acceptedBy: String(req.user._id) };
  } else if (body.declaration === false) {
    brand.declaration = undefined;
  }
  return problems;
};

/** After a verified brand changes in a way its identity rests on, admin has to look again. */
const reopenIfSensitive = (brand, sensitiveChanged) => {
  if (brand.verificationStatus !== 'verified' || !sensitiveChanged) return;
  brand.verificationStatus = 'under_review';
  brand.approvedBy = undefined;
  brand.approvedAt = undefined;
  brand.isCurated = false;
  brand.isSpotlighted = false;
};

/** GET /api/seller/brands — every brand this seller owns, oldest first. */
const listMyBrands = async (req, res, next) => {
  try {
    const brands = await Brand.find({ seller: req.user._id }).select(Brand.PRIVATE_FIELDS).sort({ createdAt: 1 });
    const counts = await Product.aggregate([
      { $match: { seller: req.user._id } },
      { $group: { _id: '$brand', n: { $sum: 1 } } },
    ]);
    const byBrand = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({ success: true, data: brands.map((b) => presentBrand(b, { productCount: byBrand.get(String(b._id)) || 0 })) });
  } catch (error) {
    next(error);
  }
};

/** GET /api/seller/brands/:id */
const getMyBrandById = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');
    res.json({ success: true, data: presentBrand(brand, { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/seller/brands — start a brand. It is a draft until the seller submits it. */
const createMyBrand = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return fail(res, 400, 'name is required');
    if (name.length > 80) return fail(res, 400, 'The brand name can be at most 80 characters');
    if ((await Brand.countDocuments({ seller: req.user._id })) >= Brand.MAX_BRANDS_PER_SELLER) {
      return fail(res, 409, `You can have at most ${Brand.MAX_BRANDS_PER_SELLER} brands`);
    }
    if (await nameTakenBySeller(req.user._id, name)) return fail(res, 409, 'You already have a brand with this name');
    const brand = new Brand({ seller: req.user._id, name, slug: await freeSlug(name, req), verificationStatus: 'draft' });
    const problems = applyInput(brand, req.body, req);
    if (problems.length) return fail(res, 400, problems[0].message, { errors: problems });
    await brand.save();
    const saved = await ownBrand(req, brand._id);
    res.status(201).json({ success: true, data: presentBrand(saved, { productCount: 0 }) });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/seller/brands/:id — edit one of the seller's own brands.
 * On a verified brand, changing what its identity rests on (name, type, owner, trademark, authorisation)
 * sends it back to review; cosmetic changes (description, story, links, contact...) do not.
 */
const updateMyBrand = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');

    let sensitive = false;
    const { name } = req.body;
    if (name !== undefined && String(name).trim() && String(name).trim() !== brand.name) {
      if (String(name).trim().length > 80) return fail(res, 400, 'The brand name can be at most 80 characters');
      if (await nameTakenBySeller(req.user._id, String(name), brand._id)) return fail(res, 409, 'You already have a brand with this name');
      brand.name = String(name).trim();
      brand.slug = await freeSlug(brand.name, req, brand._id);
      sensitive = true;
    }
    const before = JSON.stringify([brand.brandType, brand.legalOwnerName, brand.trademark, brand.authorisation && brand.authorisation.validUntil]);
    const problems = applyInput(brand, req.body, req);
    if (problems.length) return fail(res, 400, problems[0].message, { errors: problems });
    if (before !== JSON.stringify([brand.brandType, brand.legalOwnerName, brand.trademark, brand.authorisation && brand.authorisation.validUntil])) sensitive = true;

    // (A brand made before the full form existed has no type and is only re-queued, not held to the new checklist)
    if (brand.verificationStatus === 'verified' && sensitive && brand.brandType) {
      const missing = missingForSubmission(brand);
      if (missing.length) return fail(res, 400, `This change would leave the brand incomplete: ${missing[0].message}`, { errors: missing });
    }
    reopenIfSensitive(brand, sensitive);
    await brand.save();
    res.json({ success: true, data: presentBrand(await ownBrand(req, brand._id), { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/seller/brands/:id/submit — send a complete draft (or a rejected brand, after fixing it) to admin. */
const submitMyBrand = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');
    if (!['draft', 'rejected'].includes(brand.verificationStatus)) {
      return fail(res, 409, brand.verificationStatus === 'verified' ? 'This brand is already verified' : 'This brand is already waiting for review');
    }
    const missing = missingForSubmission(brand);
    if (missing.length) return fail(res, 400, `Still needed: ${missing[0].message}`, { errors: missing });
    brand.verificationStatus = 'pending';
    brand.submittedAt = new Date();
    brand.rejectionReason = undefined;
    await brand.save();
    res.json({ success: true, data: presentBrand(await ownBrand(req, brand._id), { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

const DOC_FIELDS = {
  trademarkCertificate: { get: (b) => b.trademark && b.trademark.certificate, set: (b, url) => { b.trademark = { ...(b.trademark ? b.trademark.toObject?.() || b.trademark : {}), certificate: url }; }, sensitive: true },
  authorisationLetter: { get: (b) => b.authorisation && b.authorisation.letter, set: (b, url) => { b.authorisation = { ...(b.authorisation ? b.authorisation.toObject?.() || b.authorisation : {}), letter: url }; }, sensitive: true },
  purchaseInvoice: { get: (b) => b.authorisation && b.authorisation.purchaseInvoice, set: (b, url) => { b.authorisation = { ...(b.authorisation ? b.authorisation.toObject?.() || b.authorisation : {}), purchaseInvoice: url }; }, sensitive: true },
};
const MAX_PROOF_PHOTOS = 5;

/** POST /api/seller/brands/:id/documents — multipart `document` + body `type` (see DOC_FIELDS, or proofPhoto). */
const uploadMyBrandDocument = async (req, res, next) => {
  try {
    const stored = req.storedDocument;
    const brand = await ownBrand(req, req.params.id);
    if (!brand) {
      if (stored) await removeStoredDocument(stored.url);
      return fail(res, 404, 'Brand not found');
    }
    if (!stored) return fail(res, 400, 'No file uploaded');
    const { type } = req.body;

    let removedUrl;
    if (type === 'proofPhoto') {
      if ((brand.proofPhotos || []).length >= MAX_PROOF_PHOTOS) {
        await removeStoredDocument(stored.url);
        return fail(res, 409, `You can add at most ${MAX_PROOF_PHOTOS} photos`);
      }
      brand.proofPhotos = [...(brand.proofPhotos || []), stored.url];
    } else {
      const field = DOC_FIELDS[type];
      removedUrl = field.get(brand);
      field.set(brand, stored.url);
      reopenIfSensitive(brand, field.sensitive);
    }
    await brand.save();
    if (removedUrl && removedUrl !== stored.url) await removeStoredDocument(removedUrl);
    res.status(201).json({ success: true, data: presentBrand(await ownBrand(req, brand._id), { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/seller/brands/:id/documents/:type — for proofPhoto also pass ?file=<stored url>. */
const deleteMyBrandDocument = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');
    const { type } = req.params;
    let removed;
    if (type === 'proofPhoto') {
      removed = String(req.query.file || '');
      if (!(brand.proofPhotos || []).includes(removed)) return fail(res, 404, 'Photo not found');
      brand.proofPhotos = brand.proofPhotos.filter((u) => u !== removed);
    } else if (DOC_FIELDS[type]) {
      removed = DOC_FIELDS[type].get(brand);
      if (!removed) return fail(res, 404, 'Document not found');
      DOC_FIELDS[type].set(brand, undefined);
    } else {
      return fail(res, 400, 'Unknown document type');
    }
    if (brand.verificationStatus === 'verified') {
      const missing = missingForSubmission(brand);
      if (missing.length) return fail(res, 400, `A verified brand must keep: ${missing[0].message}`);
    }
    await brand.save();
    await removeStoredDocument(removed);
    res.json({ success: true, data: presentBrand(await ownBrand(req, brand._id), { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/seller/brands/:id/logo — multipart `image`; the logo is public, so it goes with the other storefront images. */
const uploadMyBrandLogo = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');
    if (!req.file || !req.file.filename) return fail(res, 400, 'No image uploaded');
    const previous = brand.logo;
    brand.logo = req.file.filename;
    await brand.save();
    if (previous && !/^https?:/i.test(previous)) storageService.remove(previous).catch(() => {});
    res.status(201).json({ success: true, data: presentBrand(await ownBrand(req, brand._id), { productCount: await Product.countDocuments({ brand: brand._id }) }) });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/seller/brands/:id — only while no product uses the brand. */
const deleteMyBrand = async (req, res, next) => {
  try {
    const brand = await ownBrand(req, req.params.id);
    if (!brand) return fail(res, 404, 'Brand not found');
    const products = await Product.countDocuments({ brand: brand._id });
    if (products > 0) return fail(res, 409, `This brand has ${products} product${products === 1 ? '' : 's'}. Move or delete them first.`);
    const files = [brand.trademark && brand.trademark.certificate, brand.authorisation && brand.authorisation.letter, brand.authorisation && brand.authorisation.purchaseInvoice, ...(brand.proofPhotos || [])].filter(Boolean);
    await brand.deleteOne();
    await Promise.all(files.map((f) => removeStoredDocument(f)));
    res.json({ success: true, data: { _id: brand._id } });
  } catch (error) {
    next(error);
  }
};

/**
 * Older single-brand endpoints, kept for existing clients.
 * GET /api/seller/brand — the seller's first brand, or null.
 * PUT /api/seller/brand — edit the first brand, or create the first one.
 */
const getMyBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findOne({ seller: req.user._id }).select(Brand.PRIVATE_FIELDS).sort({ createdAt: 1 });
    res.json({ success: true, data: brand ? presentBrand(brand) : null });
  } catch (error) {
    next(error);
  }
};

const upsertMyBrand = async (req, res, next) => {
  try {
    const first = await Brand.findOne({ seller: req.user._id }).sort({ createdAt: 1 });
    if (!first) return createMyBrand(req, res, next);
    req.params.id = String(first._id);
    return updateMyBrand(req, res, next);
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/brands/:id — admin correction of a brand's own fields
 * (logo, description, suspend via isActive). Does not affect verification.
 */
const updateBrand = async (req, res, next) => {
  try {
    const { name, description, logo, story, category, website, socialLinks, isActive } = req.body;
    const brand = await Brand.findById(req.params.id);
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });

    if (name) {
      brand.name = name;
      brand.slug = createSlug(name);
    }
    if (description !== undefined) brand.description = description;
    if (logo !== undefined) brand.logo = logo;
    if (story !== undefined) brand.story = story;
    if (category !== undefined) brand.category = category;
    if (website !== undefined) brand.website = website;
    if (socialLinks !== undefined) brand.socialLinks = socialLinks;
    if (isActive !== undefined) brand.isActive = isActive;
    // A suspended brand can't stay curated or spotlighted — see isCurated's
    // and isSpotlighted's schema comments.
    if (brand.isActive === false) {
      brand.isCurated = false;
      brand.isSpotlighted = false;
    }

    await brand.save();
    res.json({ success: true, data: brand });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/brands/:id/review — admin approves or rejects a brand.
 * This is the gate that (alongside seller approval) lets products go live.
 */
const reviewBrand = async (req, res, next) => {
  try {
    const { status, reason } = req.body;
    if (!['verified', 'rejected', 'under_review'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be one of verified, rejected, under_review',
      });
    }

    const brand = await Brand.findById(req.params.id).select(Brand.PRIVATE_FIELDS);
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });
    if (brand.verificationStatus === 'draft') {
      return res.status(409).json({ success: false, message: 'The seller has not submitted this brand yet' });
    }
    if (status === 'rejected' && !String(reason || '').trim()) {
      return res.status(400).json({ success: false, message: 'Tell the seller why the brand was rejected' });
    }
    // A brand that went through the full form can't be verified while its proof is incomplete or out of date.
    // Brands created before the form existed have no brand type and are reviewed as they always were.
    if (status === 'verified' && brand.brandType) {
      const missing = missingForSubmission(brand);
      if (missing.length) {
        return res.status(409).json({ success: false, message: `Cannot verify: ${missing[0].message}`, errors: missing });
      }
    }

    brand.verificationStatus = status;
    brand.rejectionReason = status === 'rejected' ? String(reason).trim() : undefined;
    if (status === 'verified') {
      brand.approvedBy = req.user._id;
      brand.approvedAt = new Date();
    } else {
      brand.approvedBy = undefined;
      brand.approvedAt = undefined;
      // A brand can't stay curated or spotlighted once it's no longer
      // verified — see isCurated's/isSpotlighted's schema comments.
      // (No-op when status is 'verified'.)
      brand.isCurated = false;
      brand.isSpotlighted = false;
    }

    await brand.save();
    res.json({ success: true, data: await Brand.findById(brand._id) });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/brands/:id/curate — admin marks a brand as editorially
 * curated (or removes that status), separate from verification. Kept as
 * its own endpoint rather than folded into updateBrand because it's an
 * editorial decision with its own audit trail, mirroring why reviewBrand
 * is already split out from updateBrand for the same reason.
 */
const setCuration = async (req, res, next) => {
  try {
    const { isCurated, curationNote } = req.body;
    if (typeof isCurated !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isCurated must be a boolean' });
    }

    const brand = await Brand.findById(req.params.id);
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });

    if (isCurated && !(brand.verificationStatus === 'verified' && brand.isActive)) {
      return res.status(400).json({
        success: false,
        message: 'Only a verified, active brand can be curated',
      });
    }

    brand.isCurated = isCurated;
    if (curationNote !== undefined) brand.curationNote = curationNote;
    if (!isCurated) {
      brand.curationNote = undefined;
      // Spotlighting requires curation — see isSpotlighted's schema comment.
      brand.isSpotlighted = false;
    }

    await brand.save();
    res.json({ success: true, data: brand });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/brands/spotlight — the single currently-spotlighted brand, or
 * null if none is set. A dedicated endpoint rather than a filter on the
 * general list, since "give me the one or null" is a distinct enough shape.
 */
const getSpotlightBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findOne({ isSpotlighted: true, verificationStatus: 'verified', isActive: true });
    if (!brand) return res.json({ success: true, data: null });

    // Reuses the brand's own Product.isFeatured products rather than a
    // separate curated list field — avoids duplicating "which products to
    // show" logic that already exists (see productService.getFeaturedProducts).
    const featuredProducts = await Product.find({
      brand: brand._id, isFeatured: true, isActive: true, status: 'approved',
    }).limit(4);

    const plain = brand.toObject();
    plain.featuredProducts = featuredProducts;
    res.json({ success: true, data: plain });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/brands/:id/spotlight — admin sets (or clears) the single
 * homepage-featured brand. Only one brand can be spotlighted at a time,
 * enforced here (not just by the admin UI only allowing one selection) —
 * and only a verified, active, curated brand is eligible, since
 * spotlighting an uncurated brand would undercut the curation story.
 */
const setSpotlight = async (req, res, next) => {
  try {
    const { isSpotlighted, spotlightHeadline, spotlightNote } = req.body;
    if (typeof isSpotlighted !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isSpotlighted must be a boolean' });
    }

    const brand = await Brand.findById(req.params.id);
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });

    if (isSpotlighted && !(brand.verificationStatus === 'verified' && brand.isActive && brand.isCurated)) {
      return res.status(400).json({
        success: false,
        message: 'Only a verified, active, curated brand can be spotlighted',
      });
    }

    if (isSpotlighted) {
      await Brand.updateMany({ _id: { $ne: brand._id }, isSpotlighted: true }, { isSpotlighted: false });
    }

    brand.isSpotlighted = isSpotlighted;
    if (spotlightHeadline !== undefined) brand.spotlightHeadline = spotlightHeadline;
    if (spotlightNote !== undefined) brand.spotlightNote = spotlightNote;
    if (!isSpotlighted) {
      brand.spotlightHeadline = undefined;
      brand.spotlightNote = undefined;
    }

    await brand.save();
    res.json({ success: true, data: brand });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyBrandById,
  submitMyBrand,
  uploadMyBrandDocument,
  deleteMyBrandDocument,
  uploadMyBrandLogo,
  listMyBrands,
  createMyBrand,
  updateMyBrand,
  deleteMyBrand,
  getBrands,
  getBrand,
  getMyBrand,
  upsertMyBrand,
  updateBrand,
  reviewBrand,
  setCuration,
  getSpotlightBrand,
  setSpotlight,
};
