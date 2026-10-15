const mongoose = require("mongoose");

/**
 * SellerProfile
 * One-to-one with User (role: seller). Holds everything collected during
 * seller onboarding (Flipkart-style KYC): contact, business identity,
 * GSTIN / PAN, registered address, pickup locations, bank details,
 * documents, grievance officer and the seller agreement / SLA.
 */

const BUSINESS_TYPES = [
  "individual",
  "proprietorship",
  "partnership",
  "llp",
  "private_limited",
  "public_limited",
];

const PICKUP_TYPES = ["warehouse", "store", "office", "fulfillment_center"];
const ACCOUNT_TYPES = ["savings", "current"];
const ONBOARDING_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "rejected",
];

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true },
    line2: { type: String, trim: true },
    landmark: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, trim: true, default: "India" },
  },
  { _id: false },
);

const personSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    designation: { type: String, trim: true }, // Partner / Designated Partner / Director / Authorized Signatory
    mobile: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    pan: { type: String, trim: true, uppercase: true },
    din: { type: String, trim: true }, // Director Identification Number (companies)
  },
  { _id: false },
);

const pickupLocationSchema = new mongoose.Schema(
  {
    locationId: { type: String, required: true }, // internal id e.g. LOC-8F3K2A
    name: { type: String, trim: true, required: true }, // "Jaipur Warehouse"
    contactPerson: { type: String, trim: true },
    mobile: { type: String, trim: true },
    addressLine1: { type: String, trim: true },
    addressLine2: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, trim: true, default: "India" },
    gstin: { type: String, trim: true, uppercase: true },
    type: { type: String, enum: PICKUP_TYPES, default: "warehouse" },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { _id: false, timestamps: true },
);

const sellerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    // 1. Seller / contact person
    contact: {
      name: { type: String, trim: true },
      mobile: { type: String, trim: true },
      alternateMobile: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },

    // 2. Business information (fields shown depend on `type`)
    business: {
      type: { type: String, enum: BUSINESS_TYPES },
      legalName: { type: String, trim: true }, // Business / Legal name (full name for individuals)
      displayName: { type: String, trim: true }, // Trade / Display name shown to customers
      description: { type: String, trim: true },
      cin: { type: String, trim: true, uppercase: true }, // CIN (companies) / LLPIN (LLP)
      incorporationDate: { type: Date },
      authorizedSignatory: personSchema, // partnership / llp / companies
      members: [personSchema], // partners / designated partners / directors
    },

    // 3. Tax & identity (GSTIN / PAN)
    tax: {
      gstin: { type: String, trim: true, uppercase: true },
      gstRegisteredName: { type: String, trim: true },
      gstRegisteredAddress: { type: String, trim: true },
      gstExempt: { type: Boolean, default: false }, // selling only GST-exempt categories
      gstExemptReason: { type: String, trim: true },
      pan: { type: String, trim: true, uppercase: true }, // seller PAN
      panName: { type: String, trim: true }, // name as on PAN
      businessPan: { type: String, trim: true, uppercase: true }, // where applicable
    },

    // 4. Registered address
    registeredAddress: addressSchema,

    // 5. Pickup / warehouse locations
    pickupLocations: { type: [pickupLocationSchema], default: [] },

    // 6. Bank details (payouts go here)
    bank: {
      accountHolderName: { type: String, trim: true },
      bankName: { type: String, trim: true },
      branch: { type: String, trim: true },
      accountNumber: { type: String, trim: true },
      ifsc: { type: String, trim: true, uppercase: true },
      accountType: { type: String, enum: ACCOUNT_TYPES },
    },

    // 7. Uploaded documents (served from /uploads/seller-docs)
    documents: {
      gstCertificate: { type: String },
      panDocument: { type: String },
      businessPanDocument: { type: String },
      cancelledCheque: { type: String },
      signature: { type: String },
      addressProof: { type: String },
      incorporationCertificate: { type: String },
    },

    // 8. Grievance officer (mandatory under Consumer Protection (E-Commerce) Rules)
    grievanceOfficer: {
      name: { type: String, trim: true },
      designation: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      mobile: { type: String, trim: true },
      address: { type: String, trim: true },
    },

    // 9. Contract / SLA
    agreement: {
      acceptedTerms: { type: Boolean, default: false },
      acceptedSellerAgreement: { type: Boolean, default: false },
      acceptedAt: { type: Date },
      acceptedVersion: { type: String, default: "1.0" },
      acceptedIp: { type: String },
      sla: {
        dispatchTimeDays: { type: Number, min: 0, max: 30, default: 2 },
        returnWindowDays: { type: Number, min: 0, max: 90, default: 7 },
        workingDays: {
          type: [String],
          default: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        },
        // Optional: "free delivery on orders from X" for this seller's items (see utils/shippingPolicy.js)
        freeDelivery: {
          enabled: { type: Boolean, default: false },
          minOrderAmount: { type: Number, min: 0, max: 1000000, default: 0 },
        },
        returnPolicy: { type: String, trim: true },
        supportEmail: { type: String, trim: true, lowercase: true },
        supportPhone: { type: String, trim: true },
      },
    },

    // Running record of dispatch-SLA violations, maintained by the periodic
    // sweep (jobs/slaEnforcement.js) — never reset automatically, since the
    // point is to catch a *pattern* of lateness, not just today's. Admin
    // sees this via seller performance metrics (see sellerPerformanceService)
    // and can act on `flaggedForReview` manually; nothing in this codebase
    // auto-suspends a seller — that stays an admin decision (see
    // PlatformSettings.slaViolationsBeforeAutoFlag).
    slaRecord: {
      dispatchViolationCount: { type: Number, default: 0 },
      lastViolationAt: { type: Date },
      flaggedForReview: { type: Boolean, default: false },
      flaggedAt: { type: Date },
    },

    // Derived onboarding state (kept in sync by the controller)
    onboarding: {
      completionPercent: { type: Number, default: 0 },
      completedSteps: { type: [String], default: [] },
      isComplete: { type: Boolean, default: false },
      status: { type: String, enum: ONBOARDING_STATUSES, default: "draft" },
      submittedAt: { type: Date },
      reviewedAt: { type: Date },
      rejectionReason: { type: String, trim: true },
    },
  },
  { timestamps: true },
);

sellerProfileSchema.statics.BUSINESS_TYPES = BUSINESS_TYPES;
sellerProfileSchema.statics.PICKUP_TYPES = PICKUP_TYPES;
sellerProfileSchema.statics.ACCOUNT_TYPES = ACCOUNT_TYPES;
sellerProfileSchema.statics.ONBOARDING_STATUSES = ONBOARDING_STATUSES;

module.exports = mongoose.model("SellerProfile", sellerProfileSchema);
