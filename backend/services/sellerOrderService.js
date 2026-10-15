const SellerOrder = require('../models/SellerOrder');
const inventory = require('./inventoryService');
const Order = require('../models/Order');
const Product = require('../models/Product');
const SellerProfile = require('../models/SellerProfile');
const shippingService = require('./shippingService');
const orderService = require('./orderService');
const settlementService = require('./settlementService');
const { escapeRegex } = require('../utils/helpers');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const isAdminType = (userType) => userType === 'admin' || userType === 'superadmin';

// Every place we hand a SellerOrder to a client needs the customer's name/email
// alongside the order it belongs to — nested populate keeps that consistent.
const ORDER_POPULATE = {
  path: 'order',
  select: 'orderNumber shippingAddress paymentMethod paymentStatus createdAt userId',
  populate: { path: 'userId', select: 'name email phone' },
};

/** Loads a seller sub-order the actor is allowed to act on: its own seller, or any admin. */
const loadForActor = async (id, actor) => {
  const sellerOrder = await SellerOrder.findById(id).populate(ORDER_POPULATE);
  if (!sellerOrder) throw httpError('Order not found', 404);
  if (!isAdminType(actor.userType) && String(sellerOrder.seller) !== String(actor.user._id)) {
    throw httpError('Order not found', 404);
  }
  return sellerOrder;
};

// Live, read-time flag — independent of (and faster than) jobs/slaEnforcement.js,
// which owns recording/notifying/counting violations, not just showing one.
// A page load shows this the instant it's true; the sweep just doesn't run
// every second, so it's the wrong place to ask "is this late right now?".
const isDispatchOverdue = (so) =>
  ['pending', 'processing'].includes(so.status) && !!so.dispatchDeadline && new Date() > new Date(so.dispatchDeadline);

const withDispatchOverdue = (sellerOrder) => {
  const plain = sellerOrder.toObject ? sellerOrder.toObject() : sellerOrder;
  return { ...plain, isDispatchOverdue: isDispatchOverdue(plain) };
};

const withDispatchOverdueMany = (sellerOrders) => sellerOrders.map(withDispatchOverdue);

// "status" may be one status or a comma-separated group (the Orders screen's
// "In transit" tile = shipped,in_transit,out_for_delivery). Anything that isn't
// a real status is dropped, so user input never reaches the query as-is.
const statusFilter = (raw) => {
  const valid = SellerOrder.schema.path('status').enumValues;
  const list = String(raw || '').split(',').map((x) => x.trim()).filter((x) => valid.includes(x));
  if (!list.length) return undefined;
  return list.length === 1 ? list[0] : { $in: list };
};

// Sortable columns of the seller Orders screen. Two kinds:
//  - stored on the sub-order itself  → plain index-friendly sort
//  - derived (order number / customer live on the parent Order, item count is
//    summed, status sorts by workflow position not alphabet) → aggregate that
//    sorts the whole result set, then loads full documents for just this page.
// Sorting must happen server-side: the screen only ever holds one page, so a
// client-side sort would only reorder those rows.
const STATUS_FLOW = ['pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto', 'returned', 'cancelled'];
const DIRECT_SORTS = { createdAt: 'createdAt', payableAmount: 'payableAmount' };
const DERIVED_SORTS = { orderNumber: '_orderNumber', customer: '_customer', items: '_units', status: '_rank' };

const sortedPage = async (filter, sortBy, sortOrder, page, limit) => {
  const dir = sortOrder === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  if (Object.prototype.hasOwnProperty.call(DERIVED_SORTS, sortBy)) {
    const ids = await SellerOrder.aggregate([
      { $match: filter },
      { $lookup: { from: Order.collection.name, localField: 'order', foreignField: '_id', as: '_o' } },
      {
        $addFields: {
          _orderNumber: { $ifNull: [{ $arrayElemAt: ['$_o.orderNumber', 0] }, ''] },
          _customer: { $toLower: { $ifNull: [{ $arrayElemAt: ['$_o.shippingAddress.name', 0] }, ''] } },
          _units: { $sum: '$items.quantity' },
          _rank: { $indexOfArray: [STATUS_FLOW, '$status'] },
        },
      },
      // _id as the tie-breaker keeps page boundaries stable between requests
      { $sort: { [DERIVED_SORTS[sortBy]]: dir, createdAt: -1, _id: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { _id: 1 } },
    ]);
    const order = ids.map((d) => String(d._id));
    const docs = await SellerOrder.find({ _id: { $in: order } }).populate(ORDER_POPULATE);
    return docs.sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id)));
  }

  const field = Object.prototype.hasOwnProperty.call(DIRECT_SORTS, sortBy) ? DIRECT_SORTS[sortBy] : 'createdAt';
  return SellerOrder.find(filter)
    .populate(ORDER_POPULATE)
    .sort({ [field]: dir, _id: -1 })
    .skip(skip)
    .limit(limit);
};

const getMine = async (sellerId, query = {}) => {
  const { page = 1, limit = 20, status, search } = query;
  const filter = { seller: sellerId };
  const st = statusFilter(status);
  if (st) filter.status = st;

  // Search by order number or the customer's name on the shipping address
  const term = typeof search === 'string' ? search.trim().slice(0, 60) : '';
  if (term) {
    const safe = escapeRegex(term);
    filter.order = {
      $in: await Order.find({ $or: [{ orderNumber: { $regex: safe, $options: 'i' } }, { 'shippingAddress.name': { $regex: safe, $options: 'i' } }] }).distinct('_id'),
    };
  }

  const pageNum = Math.max(1, parseInt(page) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
  const total = await SellerOrder.countDocuments(filter);
  const sellerOrders = await sortedPage(filter, query.sortBy, query.sortOrder, pageNum, limitNum);

  return {
    sellerOrders: withDispatchOverdueMany(sellerOrders),
    pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum), limit: limitNum },
  };
};

/** Flat CSV rows for a seller's own orders: one row per item line, order-level columns repeated. */
const exportMine = async (sellerId, query = {}) => {
  const filter = { seller: sellerId };
  const st = statusFilter(query.status);
  if (st) filter.status = st;
  const sellerOrders = await SellerOrder.find(filter)
    .populate(ORDER_POPULATE)
    .sort({ createdAt: -1 })
    .limit(10000)
    .lean();

  const headers = [
    'Order number', 'Order date', 'Status', 'Customer', 'Phone', 'Email', 'Address', 'City', 'State', 'PIN', 'Payment method', 'Payment status',
    'Product', 'SKU', 'Variant', 'Qty', 'Unit price', 'Line total',
    'Order subtotal', 'Payable to you',
    'Courier', 'AWB', 'Shipped', 'Delivered',
  ];
  const rows = [];
  for (const so of sellerOrders) {
    const o = so.order || {};
    const a = o.shippingAddress || {};
    const u = o.userId || {};
    const base = [o.orderNumber, o.createdAt, so.status, a.name || u.name, a.phone || u.phone, u.email, a.street, a.city, a.state, a.zipCode, o.paymentMethod, o.paymentStatus];
    const tail = [so.subtotal, so.payableAmount, so.courierName, so.awb, so.shippedAt, so.deliveredAt];
    for (const it of so.items) {
      rows.push([...base, it.productTitle, it.sku, it.variantLabel, it.quantity, it.price, it.total, ...tail]);
    }
  }
  return { headers, rows };
};

// Read-only — never reuse this for a mutation (see loadForActor for that).
const getOne = async (id, actor) => withDispatchOverdue(await loadForActor(id, actor));

// Manual (dashboard) transitions a seller can make themselves. An admin
// bypasses this table entirely (see updateStatus). The courier-driven states
// (in_transit/out_for_delivery/failed_delivery/rto) are reachable manually
// too, as a correction — normal operation reaches them via the Shiprocket
// webhook (see applyCourierStatus), not a seller clicking through them.
const ALLOWED_TRANSITIONS = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto'],
  in_transit: ['out_for_delivery', 'delivered', 'failed_delivery', 'rto'],
  out_for_delivery: ['delivered', 'failed_delivery', 'rto'],
  failed_delivery: ['out_for_delivery', 'rto'],
};

// Once here, nothing (webhook or manual) should move a sellerOrder further —
// see applyCourierStatus, which uses this to reject stale/out-of-order events.
const TERMINAL_STATUSES = ['delivered', 'cancelled', 'returned', 'rto'];

/**
 * Applies a status change and its side effects (restock, settlement accrual,
 * customer email) exactly once, regardless of who or what is asking —
 * shared by the authenticated seller/admin route (updateStatus) and the
 * Shiprocket webhook (applyCourierStatus), so the safety guarantees below
 * apply identically to both instead of being reimplemented per caller.
 */
const applyStatusChange = async (sellerOrder, status, meta = {}) => {
  const previousStatus = sellerOrder.status;
  if (previousStatus === status) return sellerOrder;

  const update = { status };
  if (status === 'shipped' && !sellerOrder.shippedAt) update.shippedAt = new Date();
  else if (status === 'delivered') update.deliveredAt = new Date();
  else if (status === 'cancelled') update.cancelledAt = new Date();
  if (meta.awb) update.awb = meta.awb;
  if (meta.courierName) update.courierName = meta.courierName;
  if (meta.trackingUrl) update.trackingUrl = meta.trackingUrl;
  if (meta.fromCourier) update.lastCourierUpdateAt = new Date();

  // Compare-and-swap on the status we just validated the transition from —
  // two concurrent requests for the same sellerOrder (an admin and a seller
  // both clicking "mark delivered", a double-click, or a retried webhook)
  // must not both apply restock/accrual side effects. Whoever's write lands
  // first here wins; the loser sees `claimed === null` and re-checks reality
  // below instead of redoing those side effects a second time.
  const claimed = await SellerOrder.findOneAndUpdate(
    { _id: sellerOrder._id, status: previousStatus },
    { $set: update },
  );

  if (!claimed) {
    const current = await SellerOrder.findById(sellerOrder._id);
    if (current.status === status) return current; // another request already made this exact change
    if (meta.fromCourier) return current; // webhook lost the race — not worth failing a 200 ack over
    throw httpError(`Order status changed to "${current.status}" by another request — refresh and retry`, 409);
  }

  if (status === 'cancelled' && previousStatus !== 'cancelled') {
    await inventory.restockItems(sellerOrder.items);
  }

  if (status === 'delivered') {
    // Accrual happens here, not at checkout — a cancelled-before-shipping
    // order never posted a sale. This is financial data, so unlike the
    // fire-and-forget email below, a failure here must surface as a real
    // error rather than being swallowed; accrueForDelivery is idempotent,
    // so retrying (e.g. re-saving the status) is always safe.
    await settlementService.accrueForDelivery(sellerOrder);
  }

  Object.assign(sellerOrder, update);
  const emailExtra = status === 'cancelled' ? { cancelledBy: meta.cancelledBy || 'our team' } : {};
  orderService.sendOrderStatusEmail(sellerOrder.order, status, sellerOrder, emailExtra).catch(() => {});

  return sellerOrder;
};

const updateStatus = async (id, status, actor) => {
  const sellerOrder = await loadForActor(id, actor);

  if (!isAdminType(actor.userType)) {
    const allowed = ALLOWED_TRANSITIONS[sellerOrder.status] || [];
    if (!allowed.includes(status)) {
      throw httpError(`Cannot change status from ${sellerOrder.status} to ${status}`, 400);
    }
  }

  const cancelledBy = isAdminType(actor.userType) ? 'our team' : 'the seller';
  return applyStatusChange(sellerOrder, status, { cancelledBy });
};

// Courier-progress order, used to reject an out-of-order/stale webhook event
// (e.g. a delayed "in transit" arriving after "out for delivery" already
// landed) rather than letting it drag status backwards.
const PROGRESS_RANK = { pending: 0, processing: 1, shipped: 2, in_transit: 3, out_for_delivery: 4, delivered: 5 };
// Reachable from any non-terminal, shipped-or-later state regardless of rank —
// a courier can fail delivery or trigger an RTO from several points in the flow.
const EXCEPTION_STATUSES = ['failed_delivery', 'rto', 'cancelled'];

const isForwardCourierTransition = (current, incoming) => {
  if (TERMINAL_STATUSES.includes(current)) return false;
  if (EXCEPTION_STATUSES.includes(incoming)) return PROGRESS_RANK[current] >= PROGRESS_RANK.shipped || current === 'failed_delivery';
  if (!(current in PROGRESS_RANK) || !(incoming in PROGRESS_RANK)) return false;
  return PROGRESS_RANK[incoming] > PROGRESS_RANK[current];
};

/**
 * Best-effort mapping from Shiprocket's free-text courier status strings to
 * this app's status enum. NOTE: built from Shiprocket's documented status
 * vocabulary, not verified against a live production webhook payload (no
 * live account was available while building this) — treat as a starting
 * point and adjust the patterns here once real payloads are seen, rather
 * than assuming every courier phrasing is already covered.
 */
const COURIER_STATUS_PATTERNS = [
  [/deliver(ed)?\b(?!.*(out for|fail|undeliver))/i, 'delivered'],
  [/out\s*for\s*delivery/i, 'out_for_delivery'],
  [/rto|return(ed)?\s*to\s*origin/i, 'rto'],
  [/undeliver|delivery\s*fail|attempt\s*fail/i, 'failed_delivery'],
  [/cancel/i, 'cancelled'],
  [/in\s*transit|picked\s*up|shipped|dispatch/i, 'in_transit'],
];

const mapCourierStatus = (text) => {
  if (!text) return null;
  const match = COURIER_STATUS_PATTERNS.find(([re]) => re.test(String(text)));
  return match ? match[1] : null;
};

/**
 * Entry point for the Shiprocket webhook (routes/webhooks.js). Never throws
 * for "nothing to do" cases (unknown shipment, unmapped status text, stale
 * out-of-order event) — the webhook route always acks 200 regardless, since
 * Shiprocket retries non-2xx responses and none of those cases are transient.
 */
const applyCourierStatus = async (shipmentId, courierStatusText, meta = {}) => {
  const sellerOrder = await SellerOrder.findOne({ shipmentId: String(shipmentId) }).populate(ORDER_POPULATE);
  if (!sellerOrder) return null;

  const mapped = mapCourierStatus(courierStatusText);
  if (!mapped) return sellerOrder;

  if (!isForwardCourierTransition(sellerOrder.status, mapped)) return sellerOrder;

  return applyStatusChange(sellerOrder, mapped, { ...meta, fromCourier: true });
};

/**
 * `pickupLocationId` lets the seller pick a different one of their locations
 * for this specific shipment than whatever got auto-stamped at checkout
 * (see orderService.createOrder) — the choice stays open right up until the
 * shipment is actually created, matching the real-world case of deciding
 * which warehouse actually has the stock once it's time to pack the order.
 */
const createShipment = async (id, actor, { pickupLocationId } = {}) => {
  const sellerOrder = await loadForActor(id, actor);

  if (sellerOrder.shipmentId) {
    throw httpError('A shipment already exists for this seller order', 400);
  }
  if (sellerOrder.status !== 'processing') {
    throw httpError('Seller order must be in processing status to create a shipment', 400);
  }

  if (pickupLocationId && pickupLocationId !== sellerOrder.pickupLocationId) {
    const profile = await SellerProfile.findOne({ user: sellerOrder.seller }, 'pickupLocations').lean();
    const loc = (profile?.pickupLocations || []).find((l) => l.locationId === pickupLocationId && l.isActive !== false);
    if (!loc) throw httpError('That pickup location was not found on your profile', 400);
    sellerOrder.pickupLocationId = loc.locationId;
    sellerOrder.pickupLocationName = loc.name;
  }

  // order_id must be unique per shipment on Shiprocket's side — a parent
  // order can have several seller shipments sharing one orderNumber, so
  // disambiguate with this seller sub-order's own id.
  const shipment = await shippingService.createShipment(
    {
      orderNumber: `${sellerOrder.order.orderNumber}-${String(sellerOrder._id).slice(-6)}`,
      createdAt: sellerOrder.order.createdAt,
      paymentMethod: sellerOrder.order.paymentMethod,
      items: sellerOrder.items,
    },
    sellerOrder.order.shippingAddress,
    sellerOrder.pickupLocationName,
  );

  sellerOrder.shipmentId = shipment.shipment_id;
  sellerOrder.trackingId = shipment.tracking_id || String(shipment.shipment_id);

  // Booking a courier/AWB is a separate Shiprocket call — best-effort: if no
  // courier is currently serviceable for this pincode, the shipment still
  // exists and the seller can retry assignment rather than the whole
  // request failing (see shippingService.assignAWB).
  const awbResult = await shippingService.assignAWB(shipment.shipment_id);
  if (awbResult.awb) {
    sellerOrder.awb = awbResult.awb;
    sellerOrder.courierName = awbResult.courierName;
    sellerOrder.trackingUrl = awbResult.trackingUrl;
  }

  await sellerOrder.save();

  // awbResult.error (the real Shiprocket failure reason — e.g. no courier
  // serviceable for this pincode) used to be computed and then dropped here,
  // so the seller only ever saw a generic "no courier assigned yet" with no
  // way to know why or to retry — see retryAwb below for the recovery path.
  return {
    ...shipment,
    awbAssigned: !!awbResult.awb,
    courierName: awbResult.courierName,
    awbError: awbResult.error || null,
  };
};

/**
 * Recovery path for the case above: a shipment exists but no courier was
 * ever assigned (best-effort at creation time). Re-attempts AWB assignment
 * against the same Shiprocket shipment — does not create a new shipment.
 */
const retryAwb = async (id, actor) => {
  const sellerOrder = await loadForActor(id, actor);

  if (!sellerOrder.shipmentId) {
    throw httpError('No shipment exists yet for this seller order', 400);
  }
  if (sellerOrder.awb) {
    throw httpError('A courier is already assigned to this shipment', 400);
  }

  const awbResult = await shippingService.assignAWB(sellerOrder.shipmentId);
  if (!awbResult.awb) {
    throw httpError(awbResult.error || 'No courier is currently serviceable for this shipment', 502);
  }

  sellerOrder.awb = awbResult.awb;
  sellerOrder.courierName = awbResult.courierName;
  sellerOrder.trackingUrl = awbResult.trackingUrl;
  await sellerOrder.save();

  return sellerOrder;
};

const trackShipment = async (id, actor) => {
  const sellerOrder = await loadForActor(id, actor);
  if (!sellerOrder.shipmentId) {
    throw httpError('No shipment has been created for this seller order yet', 404);
  }
  return shippingService.trackShipment(sellerOrder.shipmentId);
};

/** Resolves a raw Shiprocket shipment id back to its SellerOrder, permission-checked. */
const trackByShipmentId = async (shipmentId, actor) => {
  const sellerOrder = await SellerOrder.findOne({ shipmentId: String(shipmentId) });
  if (!sellerOrder) throw httpError('Shipment not found', 404);
  return trackShipment(sellerOrder._id, actor);
};

module.exports = {
  getMine,
  exportMine,
  getOne,
  updateStatus,
  applyCourierStatus,
  createShipment,
  retryAwb,
  trackShipment,
  trackByShipmentId,
  loadForActor,
};
