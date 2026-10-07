const mongoose = require('mongoose');
const Brand = require('../models/Brand');
const Product = require('../models/Product');
const { createSlug } = require('../utils/helpers');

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
    res.json({ success: true, data: brands });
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
    const brand = await Brand.findOne(query);

    if (!brand) {
      return res.status(404).json({ success: false, message: 'Brand not found' });
    }
    if (!isAdminActor(req) && (brand.verificationStatus !== 'verified' || !brand.isActive)) {
      return res.status(404).json({ success: false, message: 'Brand not found' });
    }

    res.json({ success: true, data: brand });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/seller/brand — the authenticated seller's own brand, or null
 * if they haven't created one yet.
 */
const getMyBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findOne({ seller: req.user._id });
    res.json({ success: true, data: brand });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/seller/brand — create or update the seller's one brand.
 * Editing a brand that was already verified reopens it for review so a
 * verified identity can't be quietly swapped afterward.
 */
const upsertMyBrand = async (req, res, next) => {
  try {
    const { name, logo, description, story, category, website, socialLinks } = req.body;
    let brand = await Brand.findOne({ seller: req.user._id });
    const isNewBrand = !brand;

    if (!brand) {
      if (!name) {
        return res.status(400).json({ success: false, message: 'name is required' });
      }
      const slug = createSlug(name);
      const slugTaken = await Brand.findOne({ slug });
      brand = new Brand({
        seller: req.user._id,
        name,
        slug: slugTaken ? `${slug}-${req.user._id.toString().slice(-5)}` : slug,
        verificationStatus: 'pending',
      });
    }

    const wasVerified = brand.verificationStatus === 'verified';

    if (name !== undefined && name !== brand.name) {
      brand.name = name;
      const slug = createSlug(name);
      const slugTaken = await Brand.findOne({ slug, _id: { $ne: brand._id } });
      brand.slug = slugTaken ? `${slug}-${req.user._id.toString().slice(-5)}` : slug;
    }
    if (logo !== undefined) brand.logo = logo;
    if (description !== undefined) brand.description = description;
    if (story !== undefined) brand.story = story;
    if (category !== undefined) brand.category = category;
    if (website !== undefined) brand.website = website;
    if (socialLinks !== undefined) brand.socialLinks = socialLinks;

    // Any profile edit after verification re-queues it — closes the loophole
    // where a verified brand quietly rebrands (see architecture spec §00).
    if (wasVerified) {
      brand.verificationStatus = 'under_review';
      brand.approvedBy = undefined;
      brand.approvedAt = undefined;
    }

    await brand.save();
    res.status(isNewBrand ? 201 : 200).json({ success: true, data: brand });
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

    const brand = await Brand.findById(req.params.id);
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });

    brand.verificationStatus = status;
    brand.rejectionReason = status === 'rejected' ? (reason || '') : undefined;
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
    res.json({ success: true, data: brand });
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
