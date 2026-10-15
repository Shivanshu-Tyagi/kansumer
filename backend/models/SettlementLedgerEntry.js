const mongoose = require('mongoose');

/**
 * SettlementLedgerEntry
 * Append-only. Every entry is immutable — corrections are new offsetting
 * entries, never edits, so the ledger stays auditable (see architecture
 * spec §07/§15). `amount` is signed: positive credits the seller, negative
 * debits them (deductions are stored negative so summing a seller's entries
 * gives their net payable directly).
 *
 * `payout` is null until the entry is swept into a Payout by
 * settlementService.runSettlementCycle(); that's what "unsettled" means.
 */
// 'commission' is no longer posted; it stays listed only so ledger rows written before commission was removed still load.
const TYPES = ['sale', 'commission', 'refund', 'cancellation', 'adjustment'];

const settlementLedgerEntrySchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sellerOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerOrder', required: true, index: true },
    type: { type: String, enum: TYPES, required: true },
    amount: { type: Number, required: true },
    note: { type: String, trim: true },
    payout: { type: mongoose.Schema.Types.ObjectId, ref: 'Payout', default: null, index: true },
  },
  { timestamps: true },
);

// A given sellerOrder can only ever post one entry of a given type (one sale,
// one refund — no partial refunds yet, see ReturnCase). This
// is the real guard against double-accrual/double-refund; the .exists() check
// in settlementService is just a fast-path, this index is what makes it safe
// under concurrent requests.
settlementLedgerEntrySchema.index({ sellerOrder: 1, type: 1 }, { unique: true });

settlementLedgerEntrySchema.statics.TYPES = TYPES;

module.exports = mongoose.model('SettlementLedgerEntry', settlementLedgerEntrySchema);
