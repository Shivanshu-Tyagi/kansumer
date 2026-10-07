const mongoose = require('mongoose');

/**
 * ReturnCase
 * One per seller sub-order, never the whole (possibly multi-seller) Order —
 * a customer's return of one seller's items is that seller's problem to
 * review and inspect, not something another seller in the same checkout
 * should see or be affected by. Covers the whole SellerOrder for now (no
 * per-line-item partial returns yet — same simplification already applied
 * to fulfilment; see architecture spec §16/§00).
 *
 * Flow: requested -> seller reviews -> approved/rejected
 *   -> (if approved) a real reverse pickup is booked with Shiprocket
 *      (pickup_scheduled) -> courier collects it (picked_up) -> in transit
 *      back to the seller -> seller marks received + inspects -> admin
 *      processes the refund (ledger reversal, stock restored only if the
 *      inspection passed).
 *
 * pickup_scheduled/picked_up/in_transit are real logistics states, not a
 * relabeling of "received" — `received` is set ONLY by the seller's own
 * explicit confirmation + inspection (see returnService.markReceived),
 * never inferred from a courier status, since whether the item actually
 * came back sellable is a judgment call no webhook can make.
 */
const STATUSES = ['requested', 'approved', 'rejected', 'pickup_scheduled', 'picked_up', 'in_transit', 'received', 'refunded'];
const INSPECTION_RESULTS = ['pending', 'pass', 'fail'];

const returnCaseSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    sellerOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerOrder', required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: STATUSES, default: 'requested' },

    sellerDecision: {
      decidedAt: { type: Date },
      rejectionReason: { type: String, trim: true },
    },

    // Reverse-pickup booking with Shiprocket — best-effort at approval time
    // (see returnService.scheduleReturnPickup); a return can sit at
    // 'approved' with none of these set if booking hasn't succeeded yet.
    returnShipmentId: { type: String },
    returnAwb: { type: String },
    returnTrackingUrl: { type: String },
    pickupScheduledAt: { type: Date },
    pickedUpAt: { type: Date },

    receivedAt: { type: Date },
    inspectionResult: { type: String, enum: INSPECTION_RESULTS, default: 'pending' },
    inspectionNote: { type: String, trim: true },

    refundAmount: { type: Number },
    refundedAt: { type: Date },
    refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },

    // Admin taking over an overdue (or otherwise stuck) case — a note, not a
    // status: it doesn't change where the return actually is in its
    // lifecycle, see isOverdue in returnService.
    escalatedAt: { type: Date },
    escalatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },

    // Set once by jobs/returnSlaEnforcement.js the first time it notices
    // this case overdue at each stage — not a status, just "already sent
    // that reminder" so an hourly sweep doesn't re-email the same person
    // every run. Same idea as SellerOrder.slaViolatedAt.
    sellerReminderSentAt: { type: Date },
    adminRefundReminderSentAt: { type: Date },
  },
  { timestamps: true },
);

returnCaseSchema.statics.STATUSES = STATUSES;
returnCaseSchema.statics.INSPECTION_RESULTS = INSPECTION_RESULTS;

module.exports = mongoose.model('ReturnCase', returnCaseSchema);
