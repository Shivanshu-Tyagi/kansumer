/**
 * Return/refund SLA enforcement — closes a real gap the post-order-lifecycle
 * audit found: dispatch SLA (see jobs/slaEnforcement.js) is the ONLY
 * lifecycle stage with a real background job. Returns/refunds only ever had
 * a passive, computed-on-read `isOverdue` flag (returnService.js) that
 * required someone to actually load the page to notice — nobody was ever
 * emailed, and the 'received' stage (return inspected, waiting on admin to
 * process the refund) had no overdue signal at all, not even that flag.
 *
 * Deliberately simpler than the dispatch job: no violation-count/flagging
 * escalation ladder — this codebase's existing seller reputation semantics
 * (SellerProfile.slaRecord.flaggedForReview) are specifically about dispatch
 * lateness, and conflating a different kind of miss into the same signal
 * would be inventing seller-scoring policy nobody asked for. Each case gets
 * exactly one reminder per stage, ever (tracked on the ReturnCase itself, not
 * re-sent every hourly run):
 *
 *   1. A return still sitting at 'requested' past returnResponseHours ->
 *      one reminder email to the seller who needs to approve/reject it.
 *   2. A return sitting at 'received' (seller already inspected it) past
 *      refundResponseHours -> one reminder email to admin, who's the only
 *      one who can actually process the refund.
 */
const cron = require('node-cron');
const ReturnCase = require('../models/ReturnCase');
const User = require('../models/User');
const mailService = require('../services/mailService');
const platformSettingsService = require('../services/platformSettingsService');

const runReturnResponseSweep = async () => {
  const now = new Date();
  const returnResponseHours = await platformSettingsService.getReturnResponseHours();
  const cutoff = new Date(now.getTime() - returnResponseHours * 60 * 60 * 1000);

  const candidates = await ReturnCase.find({
    status: 'requested',
    createdAt: { $lt: cutoff },
    sellerReminderSentAt: null,
  }).populate('order', 'orderNumber createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount');

  let sent = 0;
  for (const returnCase of candidates) {
    // Atomic claim, same "someone else already handled this" guard as every
    // other sweep/settlement path in this codebase.
    const claimed = await ReturnCase.findOneAndUpdate(
      { _id: returnCase._id, sellerReminderSentAt: null },
      { $set: { sellerReminderSentAt: now } },
    );
    if (!claimed) continue;

    const seller = await User.findById(returnCase.seller).select('name email').lean();
    if (seller?.email && returnCase.order) {
      mailService.notifyAsync('seller_return_overdue', {
        to: seller.email,
        toName: seller.name,
        data: {
          ...mailService.orderContext(returnCase.order),
          user: { name: seller.name, email: seller.email },
          reason: returnCase.reason,
        },
      });
      sent += 1;
    }
  }
  return { checked: candidates.length, sent };
};

const runRefundReminderSweep = async () => {
  const now = new Date();
  const refundResponseHours = await platformSettingsService.getRefundResponseHours();
  const cutoff = new Date(now.getTime() - refundResponseHours * 60 * 60 * 1000);

  const candidates = await ReturnCase.find({
    status: 'received',
    receivedAt: { $lt: cutoff },
    adminRefundReminderSentAt: null,
  }).populate('order', 'orderNumber createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount');

  let sent = 0;
  for (const returnCase of candidates) {
    const claimed = await ReturnCase.findOneAndUpdate(
      { _id: returnCase._id, adminRefundReminderSentAt: null },
      { $set: { adminRefundReminderSentAt: now } },
    );
    if (!claimed) continue;

    if (returnCase.order) {
      mailService.notifyAsync('admin_refund_overdue', {
        data: { ...mailService.orderContext(returnCase.order) },
      });
      sent += 1;
    }
  }
  return { checked: candidates.length, sent };
};

const runReturnSlaSweep = async () => {
  const [returnResponse, refundReminder] = await Promise.all([
    runReturnResponseSweep(),
    runRefundReminderSweep(),
  ]);
  return { returnResponse, refundReminder };
};

let task = null;

/** Registered once at server startup (see index.js) — no-op if already running. */
const start = () => {
  if (task) return task;
  task = cron.schedule('0 * * * *', () => {
    runReturnSlaSweep().catch((error) => {
      console.error('[return sla sweep] failed:', error.message);
    });
  });
  console.log('[return sla sweep] scheduled hourly return/refund SLA enforcement');
  return task;
};

const stop = () => {
  if (task) {
    task.stop();
    task = null;
  }
};

module.exports = { runReturnResponseSweep, runRefundReminderSweep, runReturnSlaSweep, start, stop };
