const SellerProfile = require("../models/SellerProfile");
const User = require("../models/User");
const { computeOnboardingProgress } = require("../utils/onboardingProgress");
const { DOCUMENT_TYPES } = require("../utils/sellerProfileValidation");
const { removeStoredDocument } = require("../middleware/documentUpload");
const { serializeProfile, signDocumentUrl } = require("../utils/documentUrls");
const mailService = require("../services/mailService");

const BUSINESS_TYPE_LABELS = {
  individual: "Individual",
  proprietorship: "Proprietorship",
  partnership: "Partnership",
  llp: "LLP",
  private_limited: "Private limited",
  public_limited: "Public limited",
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);

/** Deep-merge `src` into `dst` (arrays & primitives are replaced). */
const deepMerge = (dst, src) => {
  const out = { ...(dst || {}) };
  Object.keys(src || {}).forEach((k) => {
    const val = src[k];
    if (isPlainObject(val) && isPlainObject(out[k])) {
      out[k] = deepMerge(out[k], val);
    } else {
      out[k] = val;
    }
  });
  return out;
};

const toPlain = (v) => (v && typeof v.toObject === "function" ? v.toObject() : v);

const genLocationId = (existing = []) => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id;
  do {
    id = "LOC-";
    for (let i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
  } while (existing.includes(id));
  return id;
};

const getOrCreateProfile = async (userId) => {
  let profile = await SellerProfile.findOne({ user: userId });
  if (!profile) {
    profile = await SellerProfile.create({ user: userId });
  }
  return profile;
};

/**
 * Recompute progress, keep denormalised fields on the profile + User in sync
 * and save. Returns { profile, progress }.
 */
const finalizeAndSave = async (profile, user) => {
  const progress = computeOnboardingProgress(profile);

  profile.onboarding.completionPercent = progress.percent;
  profile.onboarding.completedSteps = progress.completedSteps;
  profile.onboarding.isComplete = progress.isComplete;

  // If the seller edits something after submitting and the profile is no
  // longer complete, drop it back to draft so they resubmit.
  if (
    ["submitted", "under_review"].includes(profile.onboarding.status) &&
    !progress.isComplete
  ) {
    profile.onboarding.status = "draft";
    profile.onboarding.submittedAt = undefined;
  }

  await profile.save();

  // Mirror a few fields onto the User so existing admin screens keep working
  if (user) {
    const displayName =
      (profile.business && (profile.business.displayName || profile.business.legalName)) || "";
    const mobile = (profile.contact && profile.contact.mobile) || "";
    const update = {};
    if (displayName && user.businessName !== displayName) update.businessName = displayName;
    if (mobile && user.phone !== mobile) update.phone = mobile;
    if (Object.keys(update).length) {
      await User.updateOne({ _id: user._id }, { $set: update });
    }
  }

  return { profile, progress };
};

/**
 * Send a profile payload. Stored document paths are replaced with short-lived
 * signed URLs so KYC files are never reachable without authorisation.
 */
const respond = (res, payload, status = 200) => {
  const data = { ...payload };
  if (data.profile) data.profile = serializeProfile(data.profile);
  if (data.document && data.document.url) {
    data.document = { ...data.document, url: signDocumentUrl(data.document.url) };
  }
  res.status(status).json({ success: true, data });
};

/* ------------------------------------------------------------------ */
/* seller: profile                                                     */
/* ------------------------------------------------------------------ */

// GET /api/seller/profile
const getMyProfile = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const progress = computeOnboardingProgress(profile);

    // Pre-fill contact from the account on first visit
    if (!profile.contact || (!profile.contact.name && !profile.contact.email)) {
      profile.contact = {
        ...(toPlain(profile.contact) || {}),
        name: req.user.name,
        email: req.user.email,
        mobile: req.user.phone || "",
      };
    }

    respond(res, { profile, progress });
  } catch (error) {
    next(error);
  }
};

// PUT /api/seller/profile  (any subset of sections)
const updateMyProfile = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const sections = [
      "contact",
      "business",
      "tax",
      "registeredAddress",
      "bank",
      "grievanceOfficer",
      "agreement",
    ];

    sections.forEach((key) => {
      if (req.body[key] === undefined) return;
      const merged = deepMerge(toPlain(profile[key]), req.body[key]);
      profile.set(key, merged);
      profile.markModified(key);
    });

    // Stamp agreement acceptance the first time both boxes are ticked
    if (req.body.agreement) {
      const a = profile.agreement || {};
      if (a.acceptedTerms && a.acceptedSellerAgreement && !a.acceptedAt) {
        profile.agreement.acceptedAt = new Date();
        profile.agreement.acceptedIp =
          (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;
      }
      if (!(a.acceptedTerms && a.acceptedSellerAgreement)) {
        profile.agreement.acceptedAt = undefined;
      }
    }

    // When GST-exempt, drop the GST certificate requirement but keep data
    const result = await finalizeAndSave(profile, req.user);
    respond(res, result);
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------------------------------------ */
/* seller: pickup locations                                            */
/* ------------------------------------------------------------------ */

// POST /api/seller/profile/pickup-locations
const addPickupLocation = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const existingIds = profile.pickupLocations.map((l) => l.locationId);

    const loc = { ...req.body, locationId: genLocationId(existingIds) };
    if (profile.pickupLocations.length === 0) loc.isDefault = true;
    if (loc.isDefault) profile.pickupLocations.forEach((l) => (l.isDefault = false));

    profile.pickupLocations.push(loc);
    const result = await finalizeAndSave(profile, req.user);
    respond(res, { ...result, location: profile.pickupLocations[profile.pickupLocations.length - 1] }, 201);
  } catch (error) {
    next(error);
  }
};

// PUT /api/seller/profile/pickup-locations/:locationId
const updatePickupLocation = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const loc = profile.pickupLocations.find((l) => l.locationId === req.params.locationId);
    if (!loc) {
      return res.status(404).json({ success: false, message: "Pickup location not found" });
    }

    Object.keys(req.body).forEach((k) => {
      if (k === "locationId") return;
      loc[k] = req.body[k];
    });
    if (req.body.isDefault) {
      profile.pickupLocations.forEach((l) => {
        if (l.locationId !== loc.locationId) l.isDefault = false;
      });
    }
    profile.markModified("pickupLocations");

    const result = await finalizeAndSave(profile, req.user);
    respond(res, { ...result, location: loc });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/seller/profile/pickup-locations/:locationId
const deletePickupLocation = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const idx = profile.pickupLocations.findIndex((l) => l.locationId === req.params.locationId);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Pickup location not found" });
    }
    const wasDefault = profile.pickupLocations[idx].isDefault;
    profile.pickupLocations.splice(idx, 1);
    if (wasDefault && profile.pickupLocations.length) profile.pickupLocations[0].isDefault = true;
    profile.markModified("pickupLocations");

    const result = await finalizeAndSave(profile, req.user);
    respond(res, result);
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------------------------------------ */
/* seller: documents                                                   */
/* ------------------------------------------------------------------ */

// POST /api/seller/profile/documents   (multipart: type, document)
const uploadMyDocument = async (req, res, next) => {
  try {
    const { type } = req.body;
    if (!DOCUMENT_TYPES.includes(type)) {
      if (req.storedDocument) await removeStoredDocument(req.storedDocument.url);
      return res.status(400).json({
        success: false,
        message: `Invalid document type. Allowed: ${DOCUMENT_TYPES.join(", ")}`,
      });
    }
    if (!req.storedDocument) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const profile = await getOrCreateProfile(req.user._id);
    const previous = profile.documents && profile.documents[type];
    profile.documents = { ...(toPlain(profile.documents) || {}), [type]: req.storedDocument.url };
    profile.markModified("documents");

    const result = await finalizeAndSave(profile, req.user);
    if (previous && previous !== req.storedDocument.url) await removeStoredDocument(previous);

    respond(res, { ...result, document: { type, url: req.storedDocument.url } }, 201);
  } catch (error) {
    next(error);
  }
};

// DELETE /api/seller/profile/documents/:type
const deleteMyDocument = async (req, res, next) => {
  try {
    const { type } = req.params;
    if (!DOCUMENT_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid document type" });
    }
    const profile = await getOrCreateProfile(req.user._id);
    const previous = profile.documents && profile.documents[type];
    if (previous) {
      profile.documents = { ...(toPlain(profile.documents) || {}), [type]: undefined };
      profile.markModified("documents");
    }
    const result = await finalizeAndSave(profile, req.user);
    if (previous) await removeStoredDocument(previous);
    respond(res, result);
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------------------------------------ */
/* seller: submit                                                      */
/* ------------------------------------------------------------------ */

// POST /api/seller/profile/submit
const submitOnboarding = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user._id);
    const progress = computeOnboardingProgress(profile);

    if (!progress.isComplete) {
      return res.status(400).json({
        success: false,
        message: "Onboarding is incomplete. Please fill in all required sections.",
        data: { progress },
      });
    }
    if (["submitted", "under_review"].includes(profile.onboarding.status)) {
      return res.status(400).json({
        success: false,
        message: "Your onboarding is already submitted and awaiting review.",
      });
    }

    profile.onboarding.status = "submitted";
    profile.onboarding.submittedAt = new Date();
    profile.onboarding.rejectionReason = undefined;

    const result = await finalizeAndSave(profile, req.user);
    // Submission moves the seller (back) into the admin's pending queue
    await User.updateOne({ _id: req.user._id }, { $set: { sellerStatus: "pending" } });

    const businessName =
      (profile.business && (profile.business.displayName || profile.business.legalName)) || "";
    mailService.notifyAsync("seller_onboarding_submitted", {
      to: req.user.email,
      toName: req.user.name,
      data: { user: { name: req.user.name, email: req.user.email }, businessName },
    });
    mailService.notifyAsync("admin_new_seller", {
      data: {
        seller: { name: req.user.name, email: req.user.email, phone: req.user.phone || "" },
        businessName,
        businessType: BUSINESS_TYPE_LABELS[profile.business && profile.business.type] || "",
        gstin: (profile.tax && profile.tax.gstin) || "",
      },
    });

    respond(res, result);
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------------------------------------ */
/* admin                                                               */
/* ------------------------------------------------------------------ */

// GET /api/seller/profile/:userId   (admin)
const getProfileByUserId = async (req, res, next) => {
  try {
    const profile = await SellerProfile.findOne({ user: req.params.userId }).populate(
      "user",
      "name email phone role sellerStatus businessName createdAt",
    );
    if (!profile) {
      return res.status(404).json({ success: false, message: "Seller profile not found" });
    }
    respond(res, { profile, progress: computeOnboardingProgress(profile) });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/seller/profile/:userId/review   (admin)  { status, reason }
const reviewOnboarding = async (req, res, next) => {
  try {
    const { status, reason } = req.body;
    if (reason !== undefined && (typeof reason !== "string" || reason.length > 1000)) {
      return res.status(400).json({ success: false, message: "reason must be a string of at most 1000 characters" });
    }
    if (!["under_review", "approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "status must be one of under_review, approved, rejected",
      });
    }
    const profile = await SellerProfile.findOne({ user: req.params.userId });
    if (!profile) {
      return res.status(404).json({ success: false, message: "Seller profile not found" });
    }

    profile.onboarding.status = status;
    profile.onboarding.reviewedAt = new Date();
    profile.onboarding.rejectionReason = status === "rejected" ? reason || "" : undefined;
    await profile.save();

    if (status === "approved") {
      await User.updateOne({ _id: req.params.userId }, { $set: { sellerStatus: "approved" } });
    } else {
      // Rejected / under review sellers lose approved status until re-approved
      await User.updateOne({ _id: req.params.userId }, { $set: { sellerStatus: "pending" } });
    }

    if (status === "approved" || status === "rejected") {
      const seller = await User.findById(req.params.userId).select("name email").lean();
      if (seller) {
        mailService.notifyAsync(status === "approved" ? "seller_approved" : "seller_rejected", {
          to: seller.email,
          toName: seller.name,
          data: {
            user: { name: seller.name, email: seller.email },
            businessName:
              (profile.business && (profile.business.displayName || profile.business.legalName)) || "",
            reason: status === "rejected" ? reason || "" : "",
          },
        });
      }
    }

    respond(res, { profile, progress: computeOnboardingProgress(profile) });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyProfile,
  updateMyProfile,
  addPickupLocation,
  updatePickupLocation,
  deletePickupLocation,
  uploadMyDocument,
  deleteMyDocument,
  submitOnboarding,
  getProfileByUserId,
  reviewOnboarding,
};
