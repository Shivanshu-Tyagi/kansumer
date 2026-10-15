const mongoose = require('mongoose');

/**
 * Brand
 * A seller (User, role: seller) can own several brands (up to MAX_BRANDS_PER_SELLER),
 * each created by the seller. Every brand carries its own verification status,
 * independent of the seller's KYC status and of the seller's other brands — both
 * gates must pass before a product under that brand can go live (see
 * resolveSellerAndBrand in productService.createProduct).
 */

// draft = being filled in by the seller, not sent yet. pending = sent, waiting for admin.
const VERIFICATION_STATUSES = ['draft', 'pending', 'under_review', 'verified', 'rejected'];

// How the seller relates to the brand. Decides which proof is asked for (see utils/brandRequirements.js).
const BRAND_TYPES = ['owner', 'private_label', 'authorised_reseller'];
const TRADEMARK_STATUSES = ['registered', 'applied', 'none'];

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

    country: { type: String, trim: true, default: 'India' },

    brandType: { type: String, enum: BRAND_TYPES },
    // The company that owns the brand (the trademark holder). For an authorised reseller this is NOT the seller.
    legalOwnerName: { type: String, trim: true, maxlength: 150, select: false },

    // Everything below this line is private to the seller and the admin. `select: false` means no query returns
    // it unless it asks (`+field`), so a public endpoint can never leak it by forgetting to filter.
    trademark: {
      type: {
        status: { type: String, enum: TRADEMARK_STATUSES },
        number: { type: String, trim: true, maxlength: 40 },
        classNumber: { type: Number, min: 1, max: 45 },
        filedOn: { type: Date },
        validUntil: { type: Date },
        certificate: { type: String, trim: true }, // stored private document
      },
      select: false,
      _id: false,
    },
    // Permission to sell someone else's brand
    authorisation: {
      type: {
        letter: { type: String, trim: true },
        validUntil: { type: Date },
        purchaseInvoice: { type: String, trim: true },
      },
      select: false,
      _id: false,
    },
    // Photos of products or packaging showing the brand name
    proofPhotos: { type: [String], default: [], select: false },
    contact: {
      type: { email: { type: String, trim: true, lowercase: true }, phone: { type: String, trim: true } },
      select: false,
      _id: false,
    },
    declaration: { type: { acceptedAt: { type: Date }, acceptedBy: { type: String } }, select: false, _id: false },
    submittedAt: { type: Date },

    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'draft',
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
brandSchema.statics.BRAND_TYPES = BRAND_TYPES;
brandSchema.statics.TRADEMARK_STATUSES = TRADEMARK_STATUSES;
// What select:false hides by default; the seller's and admin's own queries add these back
brandSchema.statics.PRIVATE_FIELDS = '+legalOwnerName +trademark +authorisation +proofPhotos +contact +declaration';
brandSchema.statics.MAX_BRANDS_PER_SELLER = 10;

module.exports = mongoose.model('Brand', brandSchema);
