const mongoose = require('mongoose');
const SellerOrder = require('../models/SellerOrder');
const SettlementLedgerEntry = require('../models/SettlementLedgerEntry');
const Payout = require('../models/Payout');
const platformSettingsService = require('./platformSettingsService');

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Posts the accrual for a seller order the moment it's marked delivered —
 * never at checkout, since a cancelled-before-shipping order should never
 * accrue (see architecture spec §07). Idempotent: re-delivering the same
 * order (e.g. an admin correction) never double-posts.
 */
const accrueForDelivery = async (sellerOrder) => {
  const alreadyAccrued = await SettlementLedgerEntry.exists({ sellerOrder: sellerOrder._id, type: 'sale' });
  if (alreadyAccrued) return;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await SettlementLedgerEntry.create(
        [
          {
            seller: sellerOrder.seller,
            sellerOrder: sellerOrder._id,
            type: 'sale',
            amount: sellerOrder.subtotal,
          },
          {
            seller: sellerOrder.seller,
            sellerOrder: sellerOrder._id,
            type: 'commission',
            amount: -sellerOrder.commissionAmount,
          },
        ],
        { session, ordered: true },
      );
    });
  } catch (error) {
    // Lost the race to a concurrent call for the same sellerOrder (e.g. the
    // status was saved twice in quick succession) — the unique index on
    // {sellerOrder, type} caught it, which is exactly what "idempotent"
    // means here, so this is not a failure.
    if (error?.code !== 11000) throw error;
  } finally {
    session.endSession();
  }
};

/**
 * A seller's ledger + running totals. `pendingPayable` is the sum of every
 * entry not yet swept into a Payout — it can include entries still inside
 * the settlement holdback window, not just ones ready to pay out now.
 */
const getSellerLedger = async (sellerId) => {
  const entries = await SettlementLedgerEntry.find({ seller: sellerId })
    .sort({ createdAt: -1 })
    .limit(200)
    .populate({ path: 'sellerOrder', select: 'order status', populate: { path: 'order', select: 'orderNumber' } });

  const payouts = await Payout.find({ seller: sellerId }).sort({ createdAt: -1 });

  const totalSales = round2(entries.filter((e) => e.type === 'sale').reduce((s, e) => s + e.amount, 0));
  const totalCommission = round2(entries.filter((e) => e.type === 'commission').reduce((s, e) => s + e.amount, 0));
  const totalPaid = round2(payouts.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalPayable, 0));
  const pendingPayable = round2(entries.filter((e) => !e.payout).reduce((s, e) => s + e.amount, 0));

  return {
    entries,
    payouts,
    summary: { totalSales, totalCommission, totalPaid, pendingPayable },
  };
};

/** Admin overview: every seller who has at least one ledger entry, with their running balance. */
const getAllSellerSummaries = async () => {
  const rows = await SettlementLedgerEntry.aggregate([
    {
      $group: {
        _id: '$seller',
        totalSales: { $sum: { $cond: [{ $eq: ['$type', 'sale'] }, '$amount', 0] } },
        totalCommission: { $sum: { $cond: [{ $eq: ['$type', 'commission'] }, '$amount', 0] } },
        pendingPayable: { $sum: { $cond: [{ $eq: ['$payout', null] }, '$amount', 0] } },
      },
    },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'seller' } },
    { $unwind: '$seller' },
    {
      $project: {
        seller: { _id: '$seller._id', name: '$seller.name', businessName: '$seller.businessName', email: '$seller.email' },
        totalSales: 1,
        totalCommission: 1,
        pendingPayable: 1,
      },
    },
    { $sort: { pendingPayable: -1 } },
  ]);
  return rows;
};

/**
 * Sweeps every unsettled ledger entry that has cleared the settlement
 * holdback window into one Payout per seller. Entries whose net is <= 0
 * (e.g. adjustments outweigh sales) are left unsettled and simply roll into
 * the next cycle alongside new entries, rather than blocking or erroring.
 */
const runSettlementCycle = async () => {
  const cycleDays = await platformSettingsService.getSettlementCycleDays();
  const cutoff = new Date(Date.now() - cycleDays * 24 * 60 * 60 * 1000);

  const eligibleSellerOrderIds = await SellerOrder.find({
    status: 'delivered',
    deliveredAt: { $lte: cutoff },
  }).distinct('_id');

  const entries = await SettlementLedgerEntry.find({
    sellerOrder: { $in: eligibleSellerOrderIds },
    payout: null,
  });

  const bySeller = new Map();
  entries.forEach((e) => {
    const key = String(e.seller);
    if (!bySeller.has(key)) bySeller.set(key, []);
    bySeller.get(key).push(e);
  });

  const payouts = [];
  const skippedSellers = [];
  for (const [sellerId, sellerEntries] of bySeller) {
    const total = round2(sellerEntries.reduce((sum, e) => sum + e.amount, 0));
    if (total <= 0) continue; // net owed isn't positive yet — carries to the next cycle

    const dates = sellerEntries.map((e) => e.createdAt.getTime());
    const entryIds = sellerEntries.map((e) => e._id);
    const periodStart = new Date(Math.min(...dates));
    const periodEnd = new Date(Math.max(...dates));

    // Claiming these entries into a Payout must be one atomic unit: if a
    // second settlement run is racing this one for the same seller, only
    // one of them may create a Payout and mark these entries settled. The
    // transaction gives MongoDB's write-conflict detection a chance to
    // reject the loser (it throws, gets retried by withTransaction, and on
    // retry sees `payout: null` no longer matches — see the updateMany
    // guard below) instead of both runs succeeding and double-paying. The
    // unique index on Payout{seller,periodStart,periodEnd} is the same
    // guard again at the storage layer, in case two runs computed an
    // identical period from an identical entry set.
    const session = await mongoose.startSession();
    try {
      let payout;
      await session.withTransaction(async () => {
        payout = new Payout({ seller: sellerId, periodStart, periodEnd, totalPayable: total, status: 'pending' });
        await payout.save({ session });

        const claim = await SettlementLedgerEntry.updateMany(
          { _id: { $in: entryIds }, payout: null },
          { $set: { payout: payout._id } },
          { session },
        );
        if (claim.modifiedCount !== entryIds.length) {
          // Someone else already claimed some of these entries between our
          // read and this write — abort rather than pay out a wrong total.
          throw new Error('Settlement entries changed mid-run, retry the cycle');
        }
      });
      payouts.push(payout);
    } catch (error) {
      if (error?.code === 11000) {
        // A concurrent settlement run already paid this seller for this
        // exact period — not a failure, just nothing left for us to do.
        skippedSellers.push(sellerId);
      } else {
        throw error;
      }
    } finally {
      session.endSession();
    }
  }
  return { payouts, skippedSellers };
};

const getAllPayouts = async (query = {}) => {
  const { page = 1, limit = 20, status } = query;
  const filter = {};
  if (status) filter.status = status;

  const total = await Payout.countDocuments(filter);
  const payouts = await Payout.find(filter)
    .populate('seller', 'name businessName email')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  return { payouts, pagination: { total, page: parseInt(page), pages: Math.ceil(total / limit), limit: parseInt(limit) } };
};

const markPayoutPaid = async (payoutId, referenceId, adminId) => {
  const payout = await Payout.findById(payoutId);
  if (!payout) {
    const err = new Error('Payout not found');
    err.statusCode = 404;
    throw err;
  }
  if (payout.status === 'paid') return payout.populate('seller', 'name businessName email');

  payout.status = 'paid';
  payout.referenceId = referenceId || '';
  payout.paidAt = new Date();
  payout.paidBy = adminId;
  await payout.save();
  // Populated so the client can replace this payout in a list without losing
  // the seller display fields (the list endpoint returns it populated too).
  return payout.populate('seller', 'name businessName email');
};

module.exports = {
  accrueForDelivery,
  getSellerLedger,
  getAllSellerSummaries,
  runSettlementCycle,
  getAllPayouts,
  markPayoutPaid,
};
