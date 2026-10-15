const mongoose = require('mongoose');

/**
 * Singleton document holding admin-configurable marketplace business rules.
 * Only one row ever exists (see getSettings in services/platformSettingsService.js);
 * new rules (dispatch SLA, return window, low-stock threshold...) get added here
 * as later phases need them, rather than hardcoding them in application code.
 */
const platformSettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, required: true, unique: true, default: 'default' },
    // Days a seller's earnings sit after delivery before they're eligible for
    // payout — a holdback in case of returns/disputes (see settlementService.js).
    settlementCycleDays: { type: Number, required: true, default: 14, min: 0, max: 90 },
    // Hours a seller has to respond to a complaint before it's flagged
    // overdue for admin to step in (see complaintService.js — there's no
    // background job to auto-escalate, this is only computed on read).
    // Hours the platform has to send its first reply to a seller's support ticket before it is flagged overdue
    ticketFirstResponseHours: { type: Number, required: true, default: 24, min: 1, max: 336 },
    complaintSlaHours: { type: Number, required: true, default: 48, min: 1, max: 336 },
    // Same idea, for a return request sitting at 'requested' with no
    // seller decision yet (see returnService.js).
    returnResponseHours: { type: Number, required: true, default: 48, min: 1, max: 336 },
    // Hours a return can sit at 'received' (seller has inspected it) before
    // admin is expected to process the refund — see jobs/returnSlaEnforcement.js.
    // Default of 72h (3 days) matches current industry refund-speed research
    // (Baymard/Loop Returns), not an arbitrary guess — like every threshold
    // here, admin can change it in Marketplace Settings.
    refundResponseHours: { type: Number, required: true, default: 72, min: 1, max: 336 },
    // Repeated dispatch-SLA misses (see jobs/slaEnforcement.js and
    // SellerProfile.slaRecord): crossing the first threshold sends admin a
    // heads-up email; crossing the second sets SellerProfile.slaRecord.flaggedForReview
    // so the seller surfaces in admin's attention list. Neither threshold
    // suspends a seller automatically — that stays an admin decision.
    slaViolationsBeforeAdminAlert: { type: Number, required: true, default: 3, min: 1, max: 100 },
    slaViolationsBeforeFlag: { type: Number, required: true, default: 5, min: 1, max: 100 },
    // Shown on the storefront's Contact / Terms / Privacy pages so customers
    // (including ones with no order yet) have a real way to reach the
    // operator. Empty until an admin sets it — the storefront then shows no
    // address rather than an invented one.
    supportEmail: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);
