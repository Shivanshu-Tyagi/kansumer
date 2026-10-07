const mongoose = require('mongoose');

/**
 * Brand
 * One-to-one with a seller (User, role: seller). A brand only exists once
 * its owning seller has created it, and it carries its own verification
 * status independent of the seller's KYC status — both gates must pass
 * before that seller's products can go live (see requireVerifiedBrand
 * usage in productService.createProduct).
 */

const VERIFICATION_STATUSES = ['pending', 'under_review', 'verified', 'rejected'];

const socialLinkSchema = new mongoose.Schema(
  {
    platform: { type: String, trim: true },
    url: { type: String, trim: true },
  },
  { _id: false },
);

const brandSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Brand name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    logo: { type: String, trim: true },
    description: { type: String, trim: true },
    story: { type: String, trim: true },
    category: { type: String, trim: true },
    website: { type: String, trim: true },
    socialLinks: { type: [socialLinkSchema], default: [] },

    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'pending',
    },
    rejectionReason: { type: String, trim: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    approvedAt: { type: Date },

    // Admin can suspend a previously-verified brand without re-running review
    isActive: { type: Boolean, default: true },

    // Editorial signal, distinct from verificationStatus: verified means
    // "we checked this is real/compliant," curated means "we chose to
    // feature this." Only ever true on a currently verified+active brand —
    // enforced server-side in brandController (reviewBrand/updateBrand/
    // setCuration), not just by the admin UI gating the toggle.
    isCurated: { type: Boolean, default: false },
    curationNote: { type: String, trim: true, maxlength: 280 },

    // Single active homepage feature ("Meet XYZ") — only ever true on a
    // currently verified+active+curated brand, and only one brand at a
    // time (enforced in brandController.setSpotlight, not just the UI).
    isSpotlighted: { type: Boolean, default: false },
    spotlightHeadline: { type: String, trim: true, maxlength: 120 },
    spotlightNote: { type: String, trim: true, maxlength: 600 },
  },
  { timestamps: true },
);

brandSchema.statics.VERIFICATION_STATUSES = VERIFICATION_STATUSES;

module.exports = mongoose.model('Brand', brandSchema);
