/**
 * Seller performance metrics — computed on demand from existing records
 * (SellerOrder, Complaint, SellerProfile.slaRecord), not a separately
 * maintained running total, so there's only ever one source of truth for
 * "what actually happened" and nothing to keep in sync. Every rate here
 * answers a real question a marketplace ops team would ask about a seller,
 * not a number invented to fill a dashboard tile.
 */
const SellerOrder = require('../models/SellerOrder');
const Complaint = require('../models/Complaint');
const SellerProfile = require('../models/SellerProfile');

const round1 = (n) => Math.round(n * 10) / 10;
// null (not 0) when there's nothing to measure yet — a brand-new seller with
// zero orders has an undefined cancellation rate, not a "perfect" 0%.
const pct = (numerator, denominator) => (denominator > 0 ? round1((numerator / denominator) * 100) : null);

const getSellerPerformance = async (sellerId) => {
  const now = new Date();

  const [total, cancelled, deliveredOrReturned, returned, complaints, dispatchJudged, dispatchLate, profile] = await Promise.all([
    SellerOrder.countDocuments({ seller: sellerId }),
    SellerOrder.countDocuments({ seller: sellerId, status: 'cancelled' }),
    SellerOrder.countDocuments({ seller: sellerId, status: { $in: ['delivered', 'returned'] } }),
    SellerOrder.countDocuments({ seller: sellerId, status: 'returned' }),
    Complaint.countDocuments({ seller: sellerId }),

    // "Judged" = orders where the dispatch question is actually answerable:
    // either they were eventually shipped, or their deadline has passed
    // while still sitting unshipped. A brand-new order still inside its
    // window isn't judged yet either way.
    SellerOrder.countDocuments({
      seller: sellerId,
      dispatchDeadline: { $ne: null },
      $or: [{ shippedAt: { $ne: null } }, { dispatchDeadline: { $lt: now } }],
    }),
    // "Late" = shipped after its own deadline, or never shipped and already
    // past deadline — covers both a slow seller and one who ships but
    // consistently misses the window, not just the ones the hourly sweep
    // happened to have already caught (slaViolatedAt only covers the latter).
    SellerOrder.countDocuments({
      seller: sellerId,
      dispatchDeadline: { $ne: null },
      $or: [
        { $expr: { $and: [{ $ne: ['$shippedAt', null] }, { $gt: ['$shippedAt', '$dispatchDeadline'] }] } },
        { shippedAt: null, dispatchDeadline: { $lt: now } },
      ],
    }),
    SellerProfile.findOne({ user: sellerId }).select('slaRecord').lean(),
  ]);

  return {
    totalOrders: total,
    cancellationRate: pct(cancelled, total),
    // Of orders that reached a delivery outcome, how many came back.
    returnRate: pct(returned, deliveredOrReturned),
    // Of all orders, how many generated a complaint at all.
    complaintRate: pct(complaints, total),
    // Of orders where "on time or not" can actually be judged, the % that were on time.
    dispatchSlaCompliance: pct(dispatchJudged - dispatchLate, dispatchJudged),
    dispatchViolationCount: profile?.slaRecord?.dispatchViolationCount || 0,
    lastSlaViolationAt: profile?.slaRecord?.lastViolationAt || null,
    flaggedForReview: profile?.slaRecord?.flaggedForReview || false,
    flaggedAt: profile?.slaRecord?.flaggedAt || null,
  };
};

module.exports = { getSellerPerformance };
