const mongoose = require('mongoose');
const Order = require('../models/Order');
const inventory = require('./inventoryService');
const SellerOrder = require('../models/SellerOrder');
const ReturnCase = require('../models/ReturnCase');
const Complaint = require('../models/Complaint');
const Cart = require('../models/Cart');
const Coupon = require('../models/Coupon');
const Product = require('../models/Product');
const User = require('../models/User');
const SellerProfile = require('../models/SellerProfile');
const { escapeRegex, scalar } = require('../utils/helpers');
const mailService = require('./mailService');
const shippingService = require('./shippingService');
const returnService = require('./returnService');
const complaintService = require('./complaintService');
const cartService = require('./cartService');
const { quoteShipping } = require('../utils/shippingPolicy');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const isAdminType = (userType) => userType === 'admin' || userType === 'superadmin';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* --------------------------- status aggregation ---------------------------- */

// pending < processing < shipped < delivered; cancelled sub-orders don't drag
// the overall status backwards — they're excluded unless *everything* is cancelled.
const STATUS_RANK = { pending: 0, processing: 1, shipped: 2, in_transit: 3, out_for_delivery: 4, delivered: 5 };
// Exceptional/terminal sub-order states excluded from the normal progress
// ranking, same treatment as cancelled/returned — an RTO or failed delivery
// on one seller's part shouldn't drag down (or get masked by) the "least
// progressed" calculation for the customer's other, still-normal sub-orders.
const EXCLUDED_FROM_PROGRESS = ['cancelled', 'returned', 'rto', 'failed_delivery'];

/**
 * The customer sees one order. Its "status" is the least-progressed of its
 * still-active seller sub-orders (the whole order isn't done until every
 * seller's part is). A terminal/exceptional status only shows once every
 * sub-order has reached one (priority: returned, then rto, then failed
 * delivery, then cancelled — each is more informative than the next for a
 * customer looking at why their order isn't simply "delivered").
 */
const computeOverallStatus = (sellerOrders) => {
  if (!sellerOrders.length) return 'pending';
  const active = sellerOrders.filter((so) => !EXCLUDED_FROM_PROGRESS.includes(so.status));
  if (!active.length) {
    if (sellerOrders.some((so) => so.status === 'returned')) return 'returned';
    if (sellerOrders.some((so) => so.status === 'rto')) return 'rto';
    if (sellerOrders.some((so) => so.status === 'failed_delivery')) return 'failed_delivery';
    return 'cancelled';
  }
  return active.reduce((worst, so) => (STATUS_RANK[so.status] < STATUS_RANK[worst] ? so.status : worst), active[0].status);
};

/** Attaches the computed overall status + (optionally scoped) sellerOrders to an order for API responses. */
const enrichOrder = (order, sellerOrders) => {
  const plain = order.toObject ? order.toObject() : order;
  return {
    ...plain,
    orderStatus: computeOverallStatus(sellerOrders),
    sellerOrders,
  };
};

const sellerOrdersFor = (orderIds) =>
  SellerOrder.find({ order: { $in: orderIds } }).populate('seller', 'name businessName email');

/**
 * Attaches a lightweight `returnCase` summary onto each of an already-
 * enriched order's `sellerOrders` entries, for customer-facing reads only —
 * just enough for the frontend to gate the "Request return" action and
 * drive the tracking timeline's return banner, without a second round trip
 * to GET /api/returns. `rejected` cases are deliberately excluded: a
 * rejected case must never block re-requesting (see
 * returnService.requestReturn's own dedup guard).
 */
const attachReturnCases = async (enriched) => {
  const soIds = enriched.sellerOrders.map((so) => so._id);
  if (!soIds.length) return enriched;

  const cases = await ReturnCase.find({ sellerOrder: { $in: soIds }, status: { $ne: 'rejected' } })
    .select('sellerOrder status refundAmount createdAt')
    .lean();
  const withOverdue = await returnService.withOverdueMany(cases);
  const bySellerOrder = new Map(withOverdue.map((rc) => [String(rc.sellerOrder), rc]));

  enriched.sellerOrders = enriched.sellerOrders.map((so) => ({
    ...(so.toObject ? so.toObject() : so),
    returnCase: bySellerOrder.get(String(so._id)) || null,
  }));
  return enriched;
};

/**
 * Attaches a lightweight `complaints` array onto each of an already-enriched
 * order's `sellerOrders` entries, same purpose and shape as
 * attachReturnCases above but for complaints — used to gate/drive the
 * "Raise a Complaint" action and the tracking page's Order Activity list.
 * Unlike returns, complaints have no dedup guard (a customer can raise more
 * than one over time), so nothing is excluded here.
 */
const attachComplaints = async (enriched) => {
  const soIds = enriched.sellerOrders.map((so) => so._id);
  if (!soIds.length) return enriched;

  const complaints = await Complaint.find({ sellerOrder: { $in: soIds } })
    .select('sellerOrder status category createdAt')
    .lean();
  const withOverdue = await complaintService.withOverdueMany(complaints);
  const bySellerOrder = new Map();
  withOverdue.forEach((c) => {
    const key = String(c.sellerOrder);
    if (!bySellerOrder.has(key)) bySellerOrder.set(key, []);
    bySellerOrder.get(key).push(c);
  });

  enriched.sellerOrders = enriched.sellerOrders.map((so) => ({
    ...(so.toObject ? so.toObject() : so),
    complaints: bySellerOrder.get(String(so._id)) || [],
  }));
  return enriched;
};

/** Attaches both returnCase and complaints summaries in one call — the shape every customer-facing order read needs. */
const attachOrderRequests = async (enriched) => attachComplaints(await attachReturnCases(enriched));

/* ------------------------------ emails ------------------------------ */

/** Customer confirmation, one email per seller involved, and the admin alert. */
const sendOrderPlacedEmails = async (order, sellerOrderDocs) => {
  const customer = await User.findById(order.userId).select('name email').lean();
  const base = mailService.orderContext(order);
  const userData = customer
    ? { name: customer.name, email: customer.email }
    : { name: order.shippingAddress.name, email: '' };

  if (customer && customer.email) {
    mailService.notifyAsync('order_confirmation', {
      to: customer.email,
      toName: customer.name,
      data: { ...base, user: userData },
    });
  }
  mailService.notifyAsync('admin_new_order', { data: { ...base, user: userData } });

  for (const sellerOrder of sellerOrderDocs) {
    const seller = await User.findById(sellerOrder.seller).select('name email').lean();
    if (!seller || !seller.email) continue;
    const ctx = mailService.orderContext(order, sellerOrder.items);
    mailService.notifyAsync('seller_new_order', {
      to: seller.email,
      toName: seller.name,
      data: {
        ...ctx,
        user: { name: seller.name, email: seller.email },
        sellerTotal: mailService.money(sellerOrder.subtotal),
      },
    });
  }
};

/** One email per product that just crossed below its lowStockThreshold on this order (see createOrder). */
const sendLowStockAlerts = async (crossings) => {
  for (const crossing of crossings) {
    const seller = await User.findById(crossing.sellerId).select('name email').lean();
    if (!seller || !seller.email) continue;
    mailService.notifyAsync('low_stock', {
      to: seller.email,
      toName: seller.name,
      data: {
        user: { name: seller.name, email: seller.email },
        productTitle: crossing.title,
        sku: crossing.sku,
        stock: crossing.stock,
        threshold: crossing.threshold,
      },
    });
  }
};

const STATUS_EVENTS = { shipped: 'order_shipped', delivered: 'order_delivered', cancelled: 'order_cancelled' };

/** Sends a status-change email scoped to one seller's items (trackingId/deliveredAt are that seller's, not the whole order's). */
const sendOrderStatusEmail = async (order, status, sellerOrder, extra = {}) => {
  const event = STATUS_EVENTS[status];
  if (!event) return;
  const customer = await User.findById(order.userId).select('name email').lean();
  if (!customer || !customer.email) return;
  mailService.notifyAsync(event, {
    to: customer.email,
    toName: customer.name,
    data: {
      ...mailService.orderContext(order, sellerOrder?.items, {
        trackingId: sellerOrder?.trackingId,
        deliveredAt: sellerOrder?.deliveredAt,
      }),
      user: { name: customer.name, email: customer.email },
      ...extra,
    },
  });
};

/* ------------------------------ viewer access ------------------------------ */

/**
 * Load an order the viewer is allowed to see, with sellerOrders scoped to
 * what they should actually see:
 *  - customers: only their own orders, every sub-order (it's their purchase)
 *  - sellers:   only orders containing their products, and only THEIR
 *               sub-order — never another seller's items/status/shipment
 *  - admins:    any order, every sub-order
 */
const getOrderForViewer = async (orderId, viewer, userType) => {
  if (isAdminType(userType)) {
    const order = await Order.findById(orderId).populate('userId', 'name email phone');
    if (!order) throw httpError('Order not found', 404);
    const sellerOrders = await sellerOrdersFor([order._id]);
    return enrichOrder(order, sellerOrders);
  }
  if (userType === 'seller') {
    const order = await Order.findById(orderId).populate('userId', 'name email phone');
    if (!order) throw httpError('Order not found', 404);
    const mine = await SellerOrder.find({ order: order._id, seller: viewer._id }).populate(
      'seller',
      'name businessName email',
    );
    if (!mine.length) throw httpError('Order not found', 404);
    return enrichOrder(order, mine);
  }
  const order = await Order.findOne({ _id: orderId, userId: viewer._id });
  if (!order) throw httpError('Order not found', 404);
  const sellerOrders = await sellerOrdersFor([order._id]);
  return attachOrderRequests(enrichOrder(order, sellerOrders));
};

/**
 * `cart` must have `items[].productId` populated (at least `.seller` and
 * `.price`/quantity are on the cart item itself already). A seller-owned
 * coupon (coupon.seller set) only discounts that seller's own items in the
 * cart — never the whole order — since that seller is the one funding it
 * (see architecture spec §00/§04: seller-funded vs platform-funded coupons).
 * A platform coupon (coupon.seller null) behaves as before: off the whole cart.
 */
const validateCoupon = async (code, userId, cart) => {
  const coupon = await Coupon.findOne({ code: code.toUpperCase(), isActive: true });

  if (!coupon) {
    throw new Error('Invalid coupon code');
  }

  const now = new Date();
  if (now < coupon.startsAt) {
    throw new Error('Coupon is not yet active');
  }

  if (now > coupon.expiresAt) {
    throw new Error('Coupon has expired');
  }

  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw new Error('Coupon usage limit reached');
  }

  if (coupon.perUserLimit) {
    const usedByUser = await Order.countDocuments({ userId, couponCode: coupon.code });
    if (usedByUser >= coupon.perUserLimit) {
      throw new Error('You have already used this coupon the maximum number of times');
    }
  }

  let relevantAmount = cart.totalAmount;
  if (coupon.seller) {
    const sellerItems = cart.items.filter(
      (item) => item.productId && String(item.productId.seller) === String(coupon.seller),
    );
    if (!sellerItems.length) {
      throw new Error('This coupon only applies to a brand you don\'t have in your cart');
    }
    relevantAmount = sellerItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  if (coupon.minOrderAmount && relevantAmount < coupon.minOrderAmount) {
    throw new Error(`Minimum order amount of ₹${coupon.minOrderAmount} required`);
  }

  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = (relevantAmount * coupon.discountValue) / 100;
    if (coupon.maxDiscountAmount && discount > coupon.maxDiscountAmount) {
      discount = coupon.maxDiscountAmount;
    }
  } else {
    discount = Math.min(coupon.discountValue, relevantAmount);
  }

  return {
    coupon,
    discount
  };
};

/* ------------------------------ orders ------------------------------ */

/**
 * `orderData.idempotencyKey`, when the client sends one, makes a retried
 * checkout request (network error, double-click, browser resubmit) return
 * the ORIGINAL order instead of creating a second one. Enforced by a unique
 * index on Order{userId, idempotencyKey} (see models/Order.js) — the lookup
 * below is just a fast path, the index is what makes it safe under a race.
 */
const findByIdempotencyKey = async (userId, idempotencyKey) => {
  if (!idempotencyKey) return null;
  const existing = await Order.findOne({ userId, idempotencyKey });
  if (!existing) return null;
  const sellerOrders = await sellerOrdersFor([existing._id]);
  return enrichOrder(existing, sellerOrders);
};

const createOrder = async (userId, orderData) => {
  // `undefined`, never `null` — the partial unique index only excludes a
  // document where this path is truly absent (see models/Order.js); an
  // explicit `null` would still count as "present" and collide across every
  // order from a caller that doesn't send a key.
  const idempotencyKey = orderData.idempotencyKey ? String(orderData.idempotencyKey).trim() : undefined;

  const replay = await findByIdempotencyKey(userId, idempotencyKey);
  if (replay) return replay;

  const cart = await Cart.findOne({ userId }).populate('items.productId');

  if (!cart || cart.items.length === 0) {
    throw new Error('Cart is empty');
  }

  for (const item of cart.items) {
    if (!item.productId || !item.productId.isActive || item.productId.status !== 'approved') {
      throw new Error('Some items in cart are no longer available');
    }
    let available;
    try {
      available = inventory.resolveSellable(item.productId, item.variantId).stock;
    } catch (e) {
      throw new Error(`${item.productId.title}: ${e.message}`);
    }
    if (available < item.quantity) {
      throw new Error(`Insufficient stock for ${item.productId.title}${item.variantLabel ? ` (${item.variantLabel})` : ''}`);
    }
  }

  let discountAmount = 0;
  let couponCode = null;
  let couponSellerId = null;
  let appliedCoupon = null;

  if (orderData.couponCode) {
    const { coupon, discount } = await validateCoupon(orderData.couponCode, userId, cart);
    discountAmount = discount;
    couponCode = coupon.code;
    couponSellerId = coupon.seller ? String(coupon.seller) : null;
    appliedCoupon = coupon;
  }

  const shippingCost = quoteShipping(cart.totalAmount, await cartService.sellerShares(cart)).cost;
  const finalAmount = cart.totalAmount - discountAmount + shippingCost;

  const orderItems = cart.items.map(item => ({
    productId: item.productId._id,
    productTitle: item.productId.title,
    variantId: item.variantId || undefined,
    variantLabel: item.variantLabel || undefined,
    sku: item.sku || undefined,
    productImage: item.productId.images?.[0] || '',
    quantity: item.quantity,
    price: item.price,
    total: item.price * item.quantity
  }));

  // Split into one SellerOrder per seller in the cart. A seller is owed the
  // full subtotal of their items — the platform takes no cut.
  // A platform coupon (couponSellerId null) doesn't touch any seller's
  // subtotal — the gap between what the customer paid and what sellers are
  // owed is simply absorbed by the platform, as it always has been. A
  // seller-owned coupon reduces *only* that seller's own subtotal (and so
  // their payable) — they're the one funding it.
  const bySeller = new Map();
  cart.items.forEach((item, idx) => {
    const sellerId = String(item.productId.seller);
    if (!bySeller.has(sellerId)) bySeller.set(sellerId, []);
    bySeller.get(sellerId).push(orderItems[idx]);
  });

  // Snapshot each seller's default pickup location now (see SellerOrder.js —
  // this is where a shipment will physically originate from, not a stock
  // location; stock stays one global number per product regardless). A
  // seller who hasn't set one up yet just gets null, same as today. Also
  // stamp their dispatch-SLA deadline here — the clock starts at order
  // placement (see SellerOrder.js and jobs/slaEnforcement.js), not later.
  const now = new Date();
  const defaultLocationBySeller = new Map();
  const locationNames = new Map();
  const dispatchDeadlineBySeller = new Map();
  const returnWindowBySeller = new Map();
  for (const sellerId of bySeller.keys()) {
    const profile = await SellerProfile.findOne({ user: sellerId }, 'pickupLocations agreement.sla.dispatchTimeDays agreement.sla.returnWindowDays').lean();
    const activeLocations = (profile?.pickupLocations || []).filter((l) => l.isActive !== false);
    const loc = activeLocations.find((l) => l.isDefault);
    defaultLocationBySeller.set(sellerId, loc ? { id: loc.locationId, name: loc.name } : null);
    // Ship from the warehouse that can supply the whole order, when there is one
    const lines = cart.items.filter((i) => String(i.productId.seller) === sellerId).map((i) => ({ product: i.productId, variantId: i.variantId, quantity: i.quantity }));
    const chosen = inventory.pickFulfilmentLocation(activeLocations, lines);
    if (chosen) {
      const chosenLoc = activeLocations.find((l) => l.locationId === chosen);
      defaultLocationBySeller.set(sellerId, { id: chosenLoc.locationId, name: chosenLoc.name });
    }
    locationNames.set(sellerId, new Map(activeLocations.map((l) => [l.locationId, l.name])));

    // Service levels are per product, with the seller's agreement as the fallback for products
    // that predate them. One shipment carries all of this seller's items, so it has to leave
    // in time for the slowest product; the return window is the strictest among them.
    const sellerProducts = cart.items.filter((i) => String(i.productId.seller) === sellerId).map((i) => i.productId);
    const defaultDispatch = profile?.agreement?.sla?.dispatchTimeDays ?? 2;
    const defaultReturn = profile?.agreement?.sla?.returnWindowDays ?? 7;
    const dispatchDays = Math.max(...sellerProducts.map((p) => p.dispatchTimeDays ?? defaultDispatch));
    returnWindowBySeller.set(sellerId, Math.min(...sellerProducts.map((p) => p.returnWindowDays ?? defaultReturn)));
    dispatchDeadlineBySeller.set(sellerId, new Date(now.getTime() + dispatchDays * 24 * 60 * 60 * 1000));
  }

  // Everything from here down either all happens or none of it does — a
  // stock claim, a coupon claim, an Order, and its SellerOrders are only
  // ever valid together. The stock/coupon claims are also each individually
  // atomic ($gte/$expr guard baked into the update filter, not a separate
  // read-then-write), which is what actually stops two concurrent checkouts
  // from both winning the last unit or the last use of a coupon — the
  // transaction on its own would only guarantee consistency, not that.
  const session = await mongoose.startSession();
  let order;
  let sellerOrderDocs;
  const lowStockCrossings = [];
  try {
    await session.withTransaction(async () => {
      lowStockCrossings.length = 0; // withTransaction may retry the callback — don't double-collect
      for (const item of cart.items) {
        // claimStock returns the PRE-update document, so `oldStock` is the
        // value before this order — comparing it against the new value is how
        // a low-stock crossing gets noticed at all, not a separate read. For
        // a variant product the crossing is judged on that variant's stock.
        const claim = await inventory.claimStock({
          productId: item.productId._id,
          variantId: item.variantId,
          quantity: item.quantity,
          session,
          preferLocationId: defaultLocationBySeller.get(String(item.productId.seller))?.id,
        });
        if (!claim) {
          throw new Error(`Insufficient stock for ${item.productId.title}${item.variantLabel ? ` (${item.variantLabel})` : ''}`);
        }
        const claimed = claim.before;
        if (claim.allocations.length) orderItems[cart.items.indexOf(item)].allocations = claim.allocations;
        const variantBefore = item.variantId ? claimed.variants.id(item.variantId) : null;
        const oldStock = variantBefore ? variantBefore.stock : claimed.stock;
        const newStock = oldStock - item.quantity;
        if (oldStock >= claimed.lowStockThreshold && newStock < claimed.lowStockThreshold) {
          lowStockCrossings.push({
            sellerId: String(claimed.seller),
            title: claimed.title + (variantBefore ? ` (${inventory.variantLabel(variantBefore)})` : ''),
            sku: variantBefore ? variantBefore.sku : claimed.sku,
            stock: newStock,
            threshold: claimed.lowStockThreshold,
          });
        }
      }

      if (appliedCoupon) {
        const claimedCoupon = await Coupon.findOneAndUpdate(
          { _id: appliedCoupon._id, $expr: { $lt: ['$usedCount', '$usageLimit'] } },
          { $inc: { usedCount: 1 } },
          { session },
        );
        if (!claimedCoupon) {
          throw new Error('Coupon usage limit reached');
        }
      }

      order = new Order({
        userId,
        items: orderItems,
        totalAmount: cart.totalAmount,
        discountAmount,
        finalAmount,
        couponCode,
        shippingAddress: orderData.shippingAddress,
        paymentMethod: orderData.paymentMethod || 'cod',
        shippingCost,
        paymentStatus: 'pending',
        idempotencyKey,
      });
      await order.save({ session });

      sellerOrderDocs = [];
      for (const [sellerId, items] of bySeller) {
        let subtotal = round2(items.reduce((sum, it) => sum + it.total, 0));
        if (couponSellerId && sellerId === couponSellerId) {
          subtotal = round2(Math.max(0, subtotal - discountAmount));
        }
        const payableAmount = subtotal;
        // Ship from where the units actually came from: one warehouse if they all did, otherwise
        // the one supplying most of them (and the order is flagged so the seller knows to pack from several)
        let defaultLocation = defaultLocationBySeller.get(sellerId);
        const taken = new Map();
        for (const it of items) for (const a of it.allocations || []) taken.set(a.locationId, (taken.get(a.locationId) || 0) + a.quantity);
        const fulfilmentSplit = taken.size > 1;
        if (taken.size) {
          const [topId] = [...taken].sort((a, b) => b[1] - a[1])[0];
          const topName = locationNames.get(sellerId)?.get(topId);
          if (topName) defaultLocation = { id: topId, name: topName };
        }
        const sellerOrderDoc = new SellerOrder({
          order: order._id,
          seller: sellerId,
          items,
          subtotal,
          payableAmount,
          pickupLocationId: defaultLocation?.id || null,
          pickupLocationName: defaultLocation?.name || null,
          fulfilmentSplit,
          dispatchDeadline: dispatchDeadlineBySeller.get(sellerId),
          returnWindowDays: returnWindowBySeller.get(sellerId),
        });
        await sellerOrderDoc.save({ session });
        sellerOrderDocs.push(sellerOrderDoc);
      }

      await Cart.findByIdAndUpdate(cart._id, { items: [], totalAmount: 0 }, { session });
    });
  } catch (error) {
    // Lost a race against a concurrent identical retry — the other request's
    // insert won, so hand back its result instead of erroring this one out.
    if (error?.code === 11000 && idempotencyKey) {
      const replayAfterConflict = await findByIdempotencyKey(userId, idempotencyKey);
      if (replayAfterConflict) return replayAfterConflict;
    }
    throw error;
  } finally {
    session.endSession();
  }

  sendOrderPlacedEmails(order, sellerOrderDocs).catch(() => {});
  if (lowStockCrossings.length) sendLowStockAlerts(lowStockCrossings).catch(() => {});

  return enrichOrder(order, sellerOrderDocs);
};

const getUserOrders = async (userId, query = {}) => {
  const { page = 1, limit = 10 } = query;

  const filter = { userId };

  const total = await Order.countDocuments(filter);
  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  const sellerOrders = await sellerOrdersFor(orders.map((o) => o._id));
  const byOrder = new Map();
  sellerOrders.forEach((so) => {
    const key = String(so.order);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(so);
  });

  return {
    orders: await Promise.all(orders.map((o) => attachOrderRequests(enrichOrder(o, byOrder.get(String(o._id)) || [])))),
    pagination: {
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      limit: parseInt(limit)
    }
  };
};

const getOrderById = async (orderId, userId) => {
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) {
    throw httpError('Order not found', 404);
  }
  const sellerOrders = await sellerOrdersFor([order._id]);
  return enrichOrder(order, sellerOrders);
};

// Sortable columns of the admin Orders screen (the screen holds one page, so sorting has to happen here)
const STATUS_FLOW = ['pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto', 'returned', 'cancelled'];
const ADMIN_DIRECT_SORTS = { createdAt: 'createdAt', finalAmount: 'finalAmount', paymentStatus: 'paymentStatus', customer: 'shippingAddress.name' };
const ADMIN_DERIVED_SORTS = { status: true };

const getAllOrders = async (query = {}) => {
  const { page = 1, limit = 20, status, paymentStatus, search, userId } = query;

  const filter = {};
  if (scalar(userId)) filter.userId = scalar(userId);
  if (scalar(paymentStatus)) filter.paymentStatus = scalar(paymentStatus);
  if (scalar(search)) {
    const safe = escapeRegex(scalar(search));
    filter.$or = [
      { orderNumber: { $regex: safe, $options: 'i' } },
      { 'shippingAddress.phone': { $regex: safe, $options: 'i' } }
    ];
  }
  // "status" filters to orders that have at least one seller sub-order in that state
  if (scalar(status)) {
    const matchingOrderIds = await SellerOrder.find({ status: scalar(status) }).distinct('order');
    filter._id = { $in: matchingOrderIds };
  }

  const total = await Order.countDocuments(filter);
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const dir = scalar(query.sortOrder) === 'asc' ? 1 : -1;
  const sortBy = scalar(query.sortBy);
  let orders;
  if (sortBy && Object.prototype.hasOwnProperty.call(ADMIN_DERIVED_SORTS, sortBy)) {
    // Status is derived from the seller sub-orders (workflow position, not alphabet), so rank in an aggregate
    // that orders the whole result set and then load full documents for just this page.
    const ids = await Order.aggregate([
      { $match: filter },
      { $lookup: { from: SellerOrder.collection.name, localField: '_id', foreignField: 'order', as: '_s' } },
      { $addFields: { _rank: { $ifNull: [{ $min: { $map: { input: '$_s', as: 's', in: { $indexOfArray: [STATUS_FLOW, '$$s.status'] } } } }, 99] } } },
      { $sort: { _rank: dir, createdAt: -1, _id: -1 } },
      { $skip: (pageNum - 1) * limitNum },
      { $limit: limitNum },
      { $project: { _id: 1 } },
    ]);
    const order = ids.map((d) => String(d._id));
    const docs = await Order.find({ _id: { $in: order } }).populate('userId', 'name email phone');
    orders = docs.sort((x, y) => order.indexOf(String(x._id)) - order.indexOf(String(y._id)));
  } else {
    const field = ADMIN_DIRECT_SORTS[sortBy] || 'createdAt';
    orders = await Order.find(filter)
      .populate('userId', 'name email phone')
      .sort({ [field]: dir, _id: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);
  }

  const sellerOrders = await sellerOrdersFor(orders.map((o) => o._id));
  const byOrder = new Map();
  sellerOrders.forEach((so) => {
    const key = String(so.order);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(so);
  });

  return {
    orders: orders.map((o) => enrichOrder(o, byOrder.get(String(o._id)) || [])),
    pagination: {
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      limit: parseInt(limit)
    }
  };
};

/** Flat CSV rows for the admin: one row per order, same filters as the Orders screen. */
const exportAllOrders = async (query = {}) => {
  const orders = [];
  for (let page = 1; page <= 100; page += 1) {
    const result = await getAllOrders({ ...query, page, limit: 100 });
    orders.push(...result.orders);
    if (page >= result.pagination.pages) break;
  }
  const headers = [
    'Order number', 'Order date', 'Order status', 'Customer', 'Email', 'Phone', 'City', 'State', 'PIN',
    'Items', 'Subtotal', 'Discount', 'Coupon', 'Shipping', 'Total', 'Payment method', 'Payment status', 'Sellers',
  ];
  const rows = orders.map((o) => {
    const a = o.shippingAddress || {};
    const u = o.userId || {};
    const sellers = [...new Set((o.sellerOrders || []).map((so) => so.seller?.businessName || so.seller?.name).filter(Boolean))].join('; ');
    return [
      o.orderNumber, o.createdAt, o.orderStatus, a.name || u.name, u.email, a.phone || u.phone, a.city, a.state, a.zipCode,
      (o.items || []).reduce((n, it) => n + (it.quantity || 0), 0), o.totalAmount, o.discountAmount || 0, o.couponCode, o.shippingCost || 0,
      o.finalAmount, o.paymentMethod, o.paymentStatus, sellers,
    ];
  });
  return { headers, rows };
};

const updatePaymentStatus = async (orderId, paymentStatus, paymentId = null) => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new Error('Order not found');
  }

  order.paymentStatus = paymentStatus;
  if (paymentId) order.paymentId = paymentId;
  await order.save();

  return order;
};

/** Customer-initiated cancel: cancels every still-cancellable seller sub-order and restores their stock. Already shipped/delivered sub-orders are left alone. */
const cancelOrder = async (orderId, userId) => {
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) {
    throw new Error('Order not found');
  }

  const sellerOrders = await sellerOrdersFor([order._id]);
  const cancellable = sellerOrders.filter((so) => ['pending', 'processing'].includes(so.status));
  if (!cancellable.length) {
    throw new Error('This order can no longer be cancelled — it has already shipped.');
  }

  for (const so of cancellable) {
    so.status = 'cancelled';
    so.cancelledAt = new Date();
    await so.save();
    await inventory.restockItems(so.items);
  }

  sendOrderStatusEmail(order, 'cancelled', cancellable[0], { cancelledBy: 'you' }).catch(() => {});
  return enrichOrder(order, sellerOrders);
};

/**
 * Admin-initiated cancel — the audit found admin had NO way to cancel or
 * intervene on a whole Order at all: cancelOrder above is hard-scoped to
 * `{_id, userId}` so only the order's own customer could ever call it, and
 * there was no admin-facing endpoint for it. Same real scope as the
 * customer-initiated version on purpose — still only cancels sub-orders
 * that haven't shipped yet, doesn't invent a force-cancel-after-shipment
 * flow (that would need real reverse-logistics/refund handling this
 * codebase doesn't have, not something to fabricate here).
 */
const adminCancelOrder = async (orderId, actor) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);

  const order = await Order.findById(orderId);
  if (!order) {
    throw httpError('Order not found', 404);
  }

  const sellerOrders = await sellerOrdersFor([order._id]);
  const cancellable = sellerOrders.filter((so) => ['pending', 'processing'].includes(so.status));
  if (!cancellable.length) {
    throw httpError('This order can no longer be cancelled — every seller sub-order has already shipped.', 400);
  }

  for (const so of cancellable) {
    so.status = 'cancelled';
    so.cancelledAt = new Date();
    await so.save();
    await inventory.restockItems(so.items);
  }

  sendOrderStatusEmail(order, 'cancelled', cancellable[0], { cancelledBy: 'our team' }).catch(() => {});
  return enrichOrder(order, sellerOrders);
};

/**
 * Thin delegator kept for the existing customer-facing route/contract
 * (POST /orders/:id/return) — the real logic is per seller sub-order now
 * (see services/returnService.js), since each seller reviews and inspects
 * their own returns independently. This creates one ReturnCase per eligible
 * sub-order and hands back the enriched order so callers see no shape change.
 */
const requestReturn = async (orderId, userId, reason) => {
  await returnService.requestReturn(orderId, userId, reason);

  const order = await Order.findOne({ _id: orderId, userId });
  const sellerOrders = await sellerOrdersFor([order._id]);
  return attachOrderRequests(enrichOrder(order, sellerOrders));
};

/** Aggregated "track my order" — one tracking result per seller sub-order the viewer can see. */
const trackOrderShipments = async (orderId, viewer, userType) => {
  const enriched = await getOrderForViewer(orderId, viewer, userType);
  const results = [];
  for (const so of enriched.sellerOrders) {
    if (!so.shipmentId) continue;
    try {
      const tracking = await shippingService.trackShipment(so.shipmentId);
      results.push({
        sellerId: so.seller?._id || so.seller,
        sellerName: so.seller?.businessName || so.seller?.name || 'Seller',
        status: so.status,
        trackingId: so.trackingId,
        tracking,
      });
    } catch (e) {
      results.push({
        sellerId: so.seller?._id || so.seller,
        sellerName: so.seller?.businessName || so.seller?.name || 'Seller',
        status: so.status,
        trackingId: so.trackingId,
        error: 'Tracking temporarily unavailable',
      });
    }
  }
  if (!results.length) {
    throw httpError('No shipment has been created for this order yet', 404);
  }
  return results;
};

module.exports = {
  validateCoupon,
  getOrderForViewer,
  computeOverallStatus,
  enrichOrder,
  sendOrderStatusEmail,
  createOrder,
  getUserOrders,
  getOrderById,
  getAllOrders,
  exportAllOrders,
  updatePaymentStatus,
  cancelOrder,
  adminCancelOrder,
  requestReturn,
  trackOrderShipments,
};
