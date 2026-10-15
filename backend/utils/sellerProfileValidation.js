const Joi = require("joi");

// Indian identifier formats
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const PINCODE_RE = /^[1-9][0-9]{5}$/;
const MOBILE_RE = /^[6-9][0-9]{9}$/;
const CIN_RE = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const LLPIN_RE = /^[A-Z]{3}-?[0-9]{4}$/;

const emptyable = (schema) => schema.allow("", null);

const mobile = emptyable(
  Joi.string().trim().pattern(MOBILE_RE).messages({
    "string.pattern.base": "must be a valid 10-digit Indian mobile number",
  }),
);
const pincode = emptyable(
  Joi.string().trim().pattern(PINCODE_RE).messages({
    "string.pattern.base": "must be a valid 6-digit pincode",
  }),
);
const gstin = emptyable(
  Joi.string().trim().uppercase().pattern(GSTIN_RE).messages({
    "string.pattern.base": "must be a valid 15-character GSTIN",
  }),
);
const pan = emptyable(
  Joi.string().trim().uppercase().pattern(PAN_RE).messages({
    "string.pattern.base": "must be a valid 10-character PAN (e.g. ABCDE1234F)",
  }),
);
const ifsc = emptyable(
  Joi.string().trim().uppercase().pattern(IFSC_RE).messages({
    "string.pattern.base": "must be a valid IFSC code (e.g. SBIN0001234)",
  }),
);
const email = emptyable(Joi.string().trim().email({ tlds: { allow: false } }));
const text = (max = 200) => emptyable(Joi.string().trim().max(max));

const addressSchema = Joi.object({
  line1: text(200),
  line2: text(200),
  landmark: text(200),
  city: text(100),
  state: text(100),
  pincode,
  country: text(60),
});

const personSchema = Joi.object({
  name: text(120),
  designation: text(80),
  mobile,
  email,
  pan,
  din: text(20),
});

const contactSchema = Joi.object({
  name: text(120),
  mobile,
  alternateMobile: mobile,
  email,
});

const businessSchema = Joi.object({
  type: emptyable(
    Joi.string().valid(
      "individual",
      "proprietorship",
      "partnership",
      "llp",
      "private_limited",
      "public_limited",
    ),
  ),
  legalName: text(200),
  displayName: text(120),
  description: text(2000),
  cin: emptyable(
    Joi.string()
      .trim()
      .uppercase()
      .custom((value, helpers) => {
        if (CIN_RE.test(value) || LLPIN_RE.test(value)) return value;
        return helpers.message("CIN / LLPIN format is invalid");
      }),
  ),
  incorporationDate: emptyable(Joi.date()),
  authorizedSignatory: personSchema,
  members: Joi.array().items(personSchema).max(25),
});

const taxSchema = Joi.object({
  gstin,
  gstRegisteredName: text(200),
  gstRegisteredAddress: text(500),
  gstExempt: Joi.boolean(),
  gstExemptReason: text(300),
  pan,
  panName: text(120),
  businessPan: pan,
});

const bankSchema = Joi.object({
  accountHolderName: text(120),
  bankName: text(120),
  branch: text(120),
  accountNumber: emptyable(
    Joi.string().trim().pattern(/^[0-9]{9,18}$/).messages({
      "string.pattern.base": "must be 9-18 digits",
    }),
  ),
  ifsc,
  accountType: emptyable(Joi.string().valid("savings", "current")),
});

const grievanceOfficerSchema = Joi.object({
  name: text(120),
  designation: text(80),
  email,
  mobile,
  address: text(500),
});

const agreementSchema = Joi.object({
  acceptedTerms: Joi.boolean(),
  acceptedSellerAgreement: Joi.boolean(),
  acceptedVersion: text(20),
  sla: Joi.object({
    dispatchTimeDays: Joi.number().integer().min(0).max(30),
    returnWindowDays: Joi.number().integer().min(0).max(90),
    workingDays: Joi.array()
      .items(Joi.string().valid("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"))
      .max(7),
    freeDelivery: Joi.object({
      enabled: Joi.boolean(),
      minOrderAmount: Joi.number().min(0).max(1000000),
    }),
    returnPolicy: text(2000),
    supportEmail: email,
    supportPhone: mobile,
  }),
});

/** Body of PUT /api/seller/profile — any subset of sections. */
const updateProfileSchema = Joi.object({
  contact: contactSchema,
  business: businessSchema,
  tax: taxSchema,
  registeredAddress: addressSchema,
  bank: bankSchema,
  grievanceOfficer: grievanceOfficerSchema,
  agreement: agreementSchema,
})
  .min(1)
  .messages({ "object.min": "Provide at least one section to update" });

const pickupLocationSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  contactPerson: text(120),
  mobile,
  addressLine1: text(200),
  addressLine2: text(200),
  city: text(100),
  state: text(100),
  pincode,
  country: text(60),
  gstin,
  type: emptyable(
    Joi.string().valid("warehouse", "store", "office", "fulfillment_center"),
  ),
  isDefault: Joi.boolean(),
  isActive: Joi.boolean(),
});

/** Same as pickupLocationSchema but every field optional (PUT). */
const pickupLocationUpdateSchema = pickupLocationSchema.fork(["name"], (s) => s.optional());

const DOCUMENT_TYPES = [
  "gstCertificate",
  "panDocument",
  "businessPanDocument",
  "cancelledCheque",
  "signature",
  "addressProof",
  "incorporationCertificate",
];

module.exports = {
  updateProfileSchema,
  pickupLocationSchema,
  pickupLocationUpdateSchema,
  DOCUMENT_TYPES,
  patterns: { GSTIN_RE, PAN_RE, IFSC_RE, PINCODE_RE, MOBILE_RE },
};
