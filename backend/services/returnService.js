const ReturnCase = require('../models/ReturnCase');
const inventory = require('./inventoryService');
const SellerOrder = require('../models/SellerOrder');
const Order = require('../models/Order');
const Product = require('../models/Product');
const SellerProfile = require('../models/SellerProfile');
const SettlementLedgerEntry = require('../models/SettlementLedgerEntry');
const User = require('../models/User');
const mailService = require('./mailService');
const shippingService = require('./shippingService');
const platformSettingsService = require('./platformSettingsService');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const isAdminType = (userType) => userType === 'admin' || userType === 'superadmin';
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const DEFAULT_RETURN_WINDOW_DAYS = 7;

const returnWindowDaysFor = async (sellerId) => {
  const profile = await SellerProfile.findOne({ user: sellerId }).select('agreement.sla.returnWindowDays');
  return profile?.agreement?.sla?.returnWindowDays ?? DEFAULT_RETURN_WINDOW_DAYS;
};

/**
 * Sitting at 'requested' longer than the configured response window with no
 * seller decision — admin's cue to step in (see escalateReturn below). Same
 * computed-on-read pattern as Complaint.isOverdue: no background job, just
 * evaluated fresh whenever a case is fetched.
 */
const withOverdue = async (returnCase) => {
  const responseHours = await platformSettingsService.getReturnResponseHours();
  const plain = returnCase.toObject ? returnCase.toObject() : returnCase;
  const ageHours = (Date.now() - new Date(plain.createdAt).getTime()) / (1000 * 60 * 60);
  return { ...plain, isOverdue: plain.status === 'requested' && ageHours > responseHours };
};

const withOverdueMany = async (returnCases) => {
  const responseHours = await platformSettingsService.getReturnResponseHours();
  return returnCases.map((rc) => {
    const plain = rc.toObject ? rc.toObject() : rc;
    const ageHours = (Date.now() - new Date(plain.createdAt).getTime()) / (1000 * 60 * 60);
    return { ...plain, isOverdue: plain.status === 'requested' && ageHours > responseHours };
  });
};

/**
 * Customer requests a return for a whole order. Creates one ReturnCase per
 * seller sub-order that's actually eligible (delivered, still inside that
 * seller's return window) — a multi-seller order can partially qualify,
 * same as cancellation. Ineligible sub-orders are silently skipped, not
 * errored, unless *none* qualify.
 */
const requestReturn = async (orderId, customerId, reason) => {
  const order = await Order.findOne({ _id: orderId, userId: customerId });
  if (!order) throw httpError('Order not found', 404);

  const sellerOrders = await SellerOrder.find({ order: order._id });
  const cases = [];

  for (const so of sellerOrders) {
    if (so.status !== 'delivered' || !so.deliveredAt) continue;
    // The window stamped on the order at purchase; older orders fall back to the seller's default
    const windowDays = so.returnWindowDays ?? (await returnWindowDaysFor(so.seller));
    const deadline = new Date(so.deliveredAt.getTime() + windowDays * 24 * 60 * 60 * 1000);
    if (new Date() > deadline) continue;

    const existing = await ReturnCase.findOne({ sellerOrder: so._id, status: { $ne: 'rejected' } });
    if (existing) continue; // already has an active return case

    const returnCase = await ReturnCase.create({
      order: order._id,
      sellerOrder: so._id,
      customer: customerId,
      seller: so.seller,
      reason,
    });
    cases.push(returnCase);
  }

  if (!cases.length) {
    throw httpError('No items on this order are eligible for return right now', 400);
  }

  const customer = await User.findById(customerId).select('name email').lean();
  if (customer?.email) {
    mailService.notifyAsync('order_return_requested', {
      to: customer.email,
      toName: customer.name,
      data: { ...mailService.orderContext(order), user: { name: customer.name, email: customer.email }, reason: reason || '' },
    });
  }

  // One email per seller whose sub-order actually got a case created —
  // `cases` is already scoped to exactly the sub-orders that qualified.
  for (const returnCase of cases) {
    const so = sellerOrders.find((s) => String(s._id) === String(returnCase.sellerOrder));
    const seller = await User.findById(returnCase.seller).select('name email').lean();
    if (!seller?.email) continue;
    mailService.notifyAsync('seller_return_requested', {
      to: seller.email,
      toName: seller.name,
      data: {
        ...mailService.orderContext(order, so?.items),
        user: { name: seller.name, email: seller.email },
        reason: reason || '',
      },
    });
  }

  return cases;
};

/**
 * Raw Mongoose document, permission-checked — for internal reuse by the
 * mutating functions below, which need to call `.save()` on it. The public
 * `loadForActor` wraps this with `isOverdue` for read-only responses; never
 * hand that plain-object version to code that's going to mutate + save it
 * (see the settlementService.markPayoutPaid / complaintService.resolve
 * comments — this codebase has hit that exact bug class before).
 */
const loadDocForActor = async (id, actor) => {
  const returnCase = await ReturnCase.findById(id)
    .populate('sellerOrder')
    .populate(
      'order',
      'orderNumber shippingAddress createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount',
    )
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');
  if (!returnCase) throw httpError('Return request not found', 404);

  if (isAdminType(actor.userType)) return returnCase;
  if (actor.userType === 'seller' && String(returnCase.seller._id) === String(actor.user._id)) return returnCase;
  if (String(returnCase.customer._id) === String(actor.user._id)) return returnCase;
  throw httpError('Return request not found', 404);
};

const loadForActor = async (id, actor) => withOverdue(await loadDocForActor(id, actor));

const getMineAsCustomer = async (customerId) =>
  withOverdueMany(
    await ReturnCase.find({ customer: customerId })
      .populate('order', 'orderNumber')
      .populate('seller', 'name businessName')
      .populate('sellerOrder', 'items payableAmount status')
      .sort({ createdAt: -1 }),
  );

const getMineAsSeller = async (sellerId, query = {}) => {
  const filter = { seller: sellerId };
  if (query.status) filter.status = query.status;
  return withOverdueMany(
    await ReturnCase.find(filter)
      .populate('order', 'orderNumber')
      .populate('customer', 'name email')
      .populate('sellerOrder', 'items payableAmount status')
      .sort({ createdAt: -1 }),
  );
};

const getAllForAdmin = async (query = {}) => {
  const { page = 1, limit = 20, status, overdueOnly } = query;
  const filter = {};
  if (status) filter.status = status;

  const total = await ReturnCase.countDocuments(filter);
  const returns = await ReturnCase.find(filter)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email')
    .populate('sellerOrder', 'items payableAmount status')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  // isOverdue is computed, not a stored field, so "overdue only" is filtered
  // in application code after the fact rather than in the Mongo query —
  // fine at this scale, same tradeoff the rest of this codebase makes
  // elsewhere (see complaintService, which has the identical shape).
  let withOverdueFlag = await withOverdueMany(returns);
  if (overdueOnly === 'true' || overdueOnly === true) {
    withOverdueFlag = withOverdueFlag.filter((rc) => rc.isOverdue);
  }

  return { returns: withOverdueFlag, pagination: { total, page: parseInt(page), pages: Math.ceil(total / limit), limit: parseInt(limit) } };
};

/**
 * Best-effort reverse-pickup booking with Shiprocket — called automatically
 * right after approval, and separately retriable (see scheduleReturnPickup)
 * if it didn't succeed then (Shiprocket down, no courier serviceable for
 * that pincode, etc). Never throws: approving a return must not fail just
 * because the shipping integration is unavailable, same reasoning as
 * assignAWB being best-effort for forward shipments.
 */
const attemptSchedulePickup = async (returnCase) => {
  try {
    const sellerOrder = returnCase.sellerOrder;
    const shipment = await shippingService.createReturnShipment(returnCase, returnCase.order, sellerOrder?.pickupLocationName);
    returnCase.returnShipmentId = shipment.shipment_id ? String(shipment.shipment_id) : undefined;
    returnCase.pickupScheduledAt = new Date();
    if (returnCase.returnShipmentId) {
      returnCase.status = 'pickup_scheduled';
    }
  } catch (error) {
    console.error('[return pickup] scheduling failed, can be retried:', error.message);
  }
};

/** Seller approves or rejects a return request. */
const reviewReturn = async (id, decision, reason, actor) => {
  const returnCase = await loadDocForActor(id, actor);
  if (actor.userType === 'seller' && returnCase.status !== 'requested') {
    throw httpError(`Cannot review a return that is already ${returnCase.status}`, 400);
  }
  if (!['approved', 'rejected'].includes(decision)) {
    throw httpError('decision must be approved or rejected', 400);
  }

  returnCase.status = decision;
  returnCase.sellerDecision = {
    decidedAt: new Date(),
    rejectionReason: decision === 'rejected' ? reason || '' : undefined,
  };

  if (decision === 'approved') {
    await attemptSchedulePickup(returnCase);
  }

  await returnCase.save();

  const customer = returnCase.customer;
  if (customer?.email) {
    mailService.notifyAsync(decision === 'approved' ? 'return_approved' : 'return_rejected', {
      to: customer.email,
      toName: customer.name,
      data: {
        ...mailService.orderContext(returnCase.order, returnCase.sellerOrder?.items),
        user: { name: customer.name, email: customer.email },
        reason: reason || '',
      },
    });
  }

  return withOverdue(returnCase);
};

/**
 * Retries reverse-pickup booking for a return whose approval-time attempt
 * didn't succeed (or that was approved before this feature existed).
 */
const scheduleReturnPickup = async (id, actor) => {
  const returnCase = await loadDocForActor(id, actor);
  if (!['approved', 'pickup_scheduled'].includes(returnCase.status)) {
    throw httpError('Only an approved return can have a pickup scheduled', 400);
  }
  if (returnCase.returnShipmentId) {
    throw httpError('A pickup has already been scheduled for this return', 400);
  }

  await attemptSchedulePickup(returnCase);
  if (!returnCase.returnShipmentId) {
    throw httpError('Could not schedule a pickup right now — check Shiprocket is configured and try again', 502);
  }
  await returnCase.save();
  return withOverdue(returnCase);
};

/** Seller (or admin) manually advances a scheduled pickup through collection/transit — see ReturnCase.js for why this isn't webhook-driven yet. */
const advancePickupStatus = async (id, status, actor) => {
  const returnCase = await loadDocForActor(id, actor);
  const allowed = { pickup_scheduled: ['picked_up'], picked_up: ['in_transit'] };
  if (!(allowed[returnCase.status] || []).includes(status)) {
    throw httpError(`Cannot change status from ${returnCase.status} to ${status}`, 400);
  }

  returnCase.status = status;
  if (status === 'picked_up') returnCase.pickedUpAt = new Date();
  await returnCase.save();
  return withOverdue(returnCase);
};

/** Admin takes over an overdue (or otherwise stuck) return — a marker, not a status change (see ReturnCase.js). */
const escalateReturn = async (id, actor) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);
  const returnCase = await loadDocForActor(id, actor);
  returnCase.escalatedAt = new Date();
  returnCase.escalatedBy = actor.user._id;
  await returnCase.save();
  return withOverdue(returnCase);
};

/** Seller confirms the returned item arrived and records inspection outcome. */
const markReceived = async (id, inspectionResult, note, actor) => {
  const returnCase = await loadDocForActor(id, actor);
  if (!['approved', 'pickup_scheduled', 'picked_up', 'in_transit'].includes(returnCase.status)) {
    throw httpError('This return is not at a stage where it can be marked received', 400);
  }
  if (!['pass', 'fail'].includes(inspectionResult)) {
    throw httpError('inspectionResult must be pass or fail', 400);
  }

  returnCase.status = 'received';
  returnCase.receivedAt = new Date();
  returnCase.inspectionResult = inspectionResult;
  returnCase.inspectionNote = note || '';
  await returnCase.save();
  return withOverdue(returnCase);
};

/**
 * Rolls the parent Order's paymentStatus up from its sellerOrders' actual
 * refund state — 'refunded' once every one of them is 'returned',
 * 'partially_refunded' once at least one is but not all (a real state for a
 * multi-seller order where only one seller's part came back). Never touches
 * a value refund logic doesn't own ('paid'/'failed' stay whatever a real
 * payment gateway integration sets them to later — see architecture audit).
 */
const syncOrderPaymentStatus = async (orderId) => {
  const sellerOrders = await SellerOrder.find({ order: orderId }).select('status');
  const refundable = sellerOrders.filter((so) => so.status !== 'cancelled');
  if (!refundable.length) return;

  const returnedCount = refundable.filter((so) => so.status === 'returned').length;
  if (returnedCount === 0) return;

  const paymentStatus = returnedCount === refundable.length ? 'refunded' : 'partially_refunded';
  await Order.findByIdAndUpdate(orderId, { paymentStatus });
};

/**
 * Admin finalizes the refund: reverses this seller order's accrual on the
 * ledger and restores stock only if the
 * item actually came back sellable. If the ledger hadn't accrued yet (the
 * sub-order was never marked delivered), there's nothing to reverse.
 */
const processRefund = async (id, actor, { override } = {}) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);

  const returnCase = await loadDocForActor(id, actor);
  if (returnCase.status !== 'received') {
    throw httpError('Return must be marked received before it can be refunded', 400);
  }
  if (returnCase.inspectionResult === 'fail' && !override) {
    throw httpError('Inspection failed — pass override:true to refund anyway', 400);
  }

  const sellerOrder = await SellerOrder.findById(returnCase.sellerOrder._id || returnCase.sellerOrder);
  const refundAmount = sellerOrder.payableAmount;
  const refundedAt = new Date();

  // Atomic claim BEFORE any money/stock side effect — the same
  // findOneAndUpdate compare-and-swap pattern used everywhere else in this
  // codebase (sellerOrderService.applyStatusChange, the SLA sweep's claim).
  // This used to be a plain read-then-save at the end of this function: two
  // concurrent refund clicks could both pass the `status !== 'received'`
  // check above before either wrote, so the second request either hit an
  // uncaught 500 off the SettlementLedgerEntry unique-index collision, or —
  // in the rarer case where the sale had never been accrued yet, so that
  // index never came into play — could double-restock the returned item's
  // stock. Claiming the transition atomically first closes both paths: a
  // losing concurrent request fails right here with a clean, expected error
  // instead of reaching either side effect at all.
  const claimed = await ReturnCase.findOneAndUpdate(
    { _id: returnCase._id, status: 'received' },
    { $set: { status: 'refunded', refundAmount, refundedAt, refundedBy: actor.user._id } },
  );
  if (!claimed) {
    throw httpError('This return has already been refunded', 409);
  }

  const alreadyAccrued = await SettlementLedgerEntry.exists({ sellerOrder: sellerOrder._id, type: 'sale' });
  if (alreadyAccrued) {
    await SettlementLedgerEntry.create({
      seller: sellerOrder.seller,
      sellerOrder: sellerOrder._id,
      type: 'refund',
      amount: -refundAmount,
      note: `Return ${returnCase._id}`,
    });
  }

  if (returnCase.inspectionResult === 'pass') {
    await inventory.restockItems(sellerOrder.items);
  }

  sellerOrder.status = 'returned';
  await sellerOrder.save();

  returnCase.status = 'refunded';
  returnCase.refundAmount = refundAmount;
  returnCase.refundedAt = refundedAt;
  returnCase.refundedBy = actor.user._id;

  // Parent Order (and, once a real gateway exists, an actual payment/refund
  // record) reflects this too — not just the sub-order and the ledger.
  await syncOrderPaymentStatus(returnCase.order._id || returnCase.order);

  const customer = returnCase.customer;
  if (customer?.email) {
    mailService.notifyAsync('refund_completed', {
      to: customer.email,
      toName: customer.name,
      data: {
        ...mailService.orderContext(returnCase.order, sellerOrder.items),
        user: { name: customer.name, email: customer.email },
        amount: mailService.money(sellerOrder.payableAmount),
      },
    });
  }

  return withOverdue(returnCase);
};

module.exports = {
  requestReturn,
  loadForActor,
  withOverdueMany,
  getMineAsCustomer,
  getMineAsSeller,
  getAllForAdmin,
  reviewReturn,
  scheduleReturnPickup,
  advancePickupStatus,
  escalateReturn,
  markReceived,
  processRefund,
  returnWindowDaysFor,
};
