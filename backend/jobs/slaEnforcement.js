/**
 * Dispatch SLA enforcement — the first real background job in this codebase.
 * Every other "SLA" in this app (complaints, returns) is deliberately
 * computed-on-read with no job at all, because a passive flag was enough
 * there. Dispatch SLA needs more than a flag: a seller who never even opens
 * their dashboard should still get emailed, and admin should still find out
 * about a pattern of lateness — neither happens without something that runs
 * on its own.
 *
 * Runs hourly. Each run:
 *   1. Finds SellerOrders still undispatched (pending/processing) past their
 *      dispatchDeadline that haven't been recorded as violated yet.
 *   2. Atomically claims each one (slaViolatedAt: null in the filter — see
 *      the same pattern used throughout settlementService/sellerOrderService
 *      for why this matters under concurrent runs) so a slow run overlapping
 *      the next scheduled tick can't double-count or double-email.
 *   3. Emails the seller, bumps their running violation count, and emails
 *      admin once configurable thresholds are crossed (see PlatformSettings).
 *
 * Nothing here ever suspends or blocks a seller account automatically —
 * crossing the higher threshold only sets a review flag admin can act on.
 */
const cron = require('node-cron');
const SellerOrder = require('../models/SellerOrder');
const SellerProfile = require('../models/SellerProfile');
const User = require('../models/User');
const mailService = require('../services/mailService');
const platformSettingsService = require('../services/platformSettingsService');

const runDispatchSlaSweep = async () => {
  const now = new Date();
  const candidates = await SellerOrder.find({
    status: { $in: ['pending', 'processing'] },
    dispatchDeadline: { $lt: now },
    slaViolatedAt: null,
  }).populate('order', 'orderNumber createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount shippingAddress');

  if (!candidates.length) return { checked: 0, violations: 0 };

  const { beforeAdminAlert, beforeFlag } = await platformSettingsService.getSlaViolationThresholds();
  let violations = 0;

  for (const sellerOrder of candidates) {
    // Atomic claim — see settlementService/sellerOrderService for the same
    // "someone else already handled this" guard under concurrent execution.
    const claimed = await SellerOrder.findOneAndUpdate(
      { _id: sellerOrder._id, slaViolatedAt: null },
      { $set: { slaViolatedAt: now } },
    );
    if (!claimed) continue; // another run already caught this one

    violations += 1;

    const seller = await User.findById(sellerOrder.seller).select('name email businessName').lean();
    if (seller?.email && sellerOrder.order) {
      const ctx = mailService.orderContext(sellerOrder.order, sellerOrder.items);
      const dispatchDeadline = new Date(sellerOrder.dispatchDeadline).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
      // notifyAsync already swallows its own promise internally — chaining
      // .catch() on its (undefined) return value throws. Fixed here before
      // it could repeat the exact bug this codebase already hit once in
      // returnService.js.
      mailService.notifyAsync('seller_dispatch_overdue', {
        to: seller.email,
        toName: seller.name,
        data: { ...ctx, user: { name: seller.name, email: seller.email }, dispatchDeadline },
      });
    }

    // Running count lives on the seller's profile, not the order — the
    // point is to catch a pattern across many orders, not re-derive it from
    // scratch every run by counting documents.
    const profile = await SellerProfile.findOneAndUpdate(
      { user: sellerOrder.seller },
      { $inc: { 'slaRecord.dispatchViolationCount': 1 }, $set: { 'slaRecord.lastViolationAt': now } },
      { new: true, upsert: true },
    );
    const count = profile.slaRecord?.dispatchViolationCount || 0;

    if (seller && count === beforeAdminAlert) {
      mailService.notifyAsync('admin_seller_sla_alert', {
        data: { seller, businessName: seller.businessName || '', violationCount: count },
      });
    }

    if (seller && count === beforeFlag) {
      await SellerProfile.updateOne(
        { user: sellerOrder.seller },
        { $set: { 'slaRecord.flaggedForReview': true, 'slaRecord.flaggedAt': now } },
      );
      mailService.notifyAsync('admin_seller_flagged', {
        data: { seller, businessName: seller.businessName || '', violationCount: count },
      });
    }
  }

  return { checked: candidates.length, violations };
};

let task = null;

/** Registered once at server startup (see index.js) — no-op if already running. */
const start = () => {
  if (task) return task;
  task = cron.schedule('0 * * * *', () => {
    runDispatchSlaSweep().catch((error) => {
      console.error('[sla sweep] failed:', error.message);
    });
  });
  console.log('[sla sweep] scheduled hourly dispatch-SLA enforcement');
  return task;
};

const stop = () => {
  if (task) {
    task.stop();
    task = null;
  }
};

module.exports = { runDispatchSlaSweep, start, stop };
