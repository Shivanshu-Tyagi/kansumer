const mongoose = require('mongoose');

/**
 * Payout
 * One per seller per settlement cycle run — the net of every unsettled
 * SettlementLedgerEntry that has cleared the settlement holdback window.
 * Created as 'pending'; there's no live payment-aggregator (Razorpay
 * Route/Cashfree) wired up yet, so an admin confirms the actual bank
 * transfer and marks it 'paid' with a reference id (see architecture spec
 * §17 — this is the seam where that integration plugs in later).
 */
const STATUSES = ['pending', 'paid', 'failed'];

const payoutSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    totalPayable: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: 'pending' },
    referenceId: { type: String, trim: true },
    paidAt: { type: Date },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

// Defense in depth on top of the transaction in settlementService.runSettlementCycle:
// even a future logic bug can't create two payouts for the same seller+period.
payoutSchema.index({ seller: 1, periodStart: 1, periodEnd: 1 }, { unique: true });

payoutSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('Payout', payoutSchema);
