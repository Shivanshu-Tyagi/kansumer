/**
 * Headline numbers for the stat cards at the top of each seller/admin screen.
 *
 * Every figure is computed by the database over the WHOLE collection (scoped
 * to the seller where relevant) — never from whatever page of rows the screen
 * happens to have loaded, which is capped and would make the cards lie.
 * Definitions deliberately mirror the screen they sit on (same status
 * groupings, same overdue rules) so a card and the tab beneath it agree.
 */
const mongoose = require('mongoose');
const SellerOrder = require('../models/SellerOrder');
const Order = require('../models/Order');
const Product = require('../models/Product');
const ReturnCase = require('../models/ReturnCase');
const Complaint = require('../models/Complaint');
const SupportTicket = require('../models/SupportTicket');
const User = require('../models/User');
const Brand = require('../models/Brand');
const BrandLead = require('../models/BrandLead');
const Collection = require('../models/Collection');
const Coupon = require('../models/Coupon');
const Review = require('../models/Review');
const platformSettingsService = require('./platformSettingsService');
const SellerProfile = require('../models/SellerProfile');

const oid = (id) => new mongoose.Types.ObjectId(String(id));
const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000);
const daysAgo = (d) => hoursAgo(d * 24);

/** { status: count } for one grouping field, optionally narrowed by `match`. */
const countBy = async (Model, match = {}, field = 'status') => {
  const rows = await Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [r._id, r.count]));
};
const sum = (counts, keys) => keys.reduce((n, k) => n + (counts[k] || 0), 0);
const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

const IN_TRANSIT = ['shipped', 'in_transit', 'out_for_delivery'];
const RETURN_IN_PROGRESS = ['approved', 'pickup_scheduled', 'picked_up', 'in_transit'];

// ---- seller -----------------------------------------------------------------

const sellerOrders = async (sellerId) => {
  const seller = oid(sellerId);
  const by = await countBy(SellerOrder, { seller });
  const overdueIn = (statuses) =>
    SellerOrder.countDocuments({ seller, status: { $in: statuses }, dispatchDeadline: { $lt: new Date() } });
  // The dispatch deadline runs from order placement, so it applies at both
  // stages — report each separately so a tile only flags what's in its own count
  const [overdueToAccept, overdueToShip] = await Promise.all([overdueIn(['pending']), overdueIn(['processing'])]);
  return {
    total: total(by),
    toAccept: by.pending || 0,
    toShip: by.processing || 0,
    inTransit: sum(by, IN_TRANSIT),
    delivered: by.delivered || 0,
    issues: sum(by, ['failed_delivery', 'rto']),
    overdueDispatch: overdueToAccept + overdueToShip,
    overdueToAccept,
    overdueToShip,
  };
};

const sellerInventory = async (sellerId) => {
  const [row] = await Product.aggregate([
    { $match: { seller: oid(sellerId) } },
    {
      $group: {
        _id: null,
        products: { $sum: 1 },
        units: { $sum: '$stock' },
        value: { $sum: { $multiply: ['$stock', '$price'] } },
        out: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
        low: {
          $sum: { $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 10] }] }] }, 1, 0] },
        },
      },
    },
  ]);
  const r = row || {};
  return { products: r.products || 0, units: r.units || 0, stockValue: Math.round(r.value || 0), lowStock: r.low || 0, outOfStock: r.out || 0 };
};

const NON_REVENUE = ['cancelled', 'returned', 'rto'];

// Gross sales for the Reports cards: goods value of the seller's revenue-counting
// sub-orders, summed in the database (the screen only ever loads ~20 orders).
const sellerSales = async (sellerId) => {
  const seller = oid(sellerId);
  const [row] = await SellerOrder.aggregate([
    { $match: { seller, status: { $nin: NON_REVENUE } } },
    { $group: { _id: null, gross: { $sum: '$subtotal' }, orders: { $sum: 1 }, units: { $sum: { $sum: '$items.quantity' } } } },
  ]);
  const totalOrders = await SellerOrder.countDocuments({ seller });
  const r = row || {};
  return {
    grossSales: Math.round((r.gross || 0) * 100) / 100,
    unitsSold: r.units || 0,
    totalOrders,
    avgOrderValue: r.orders ? Math.round(((r.gross || 0) / r.orders) * 100) / 100 : 0,
  };
};

const returnsFor = async (match) => {
  const hours = await platformSettingsService.getReturnResponseHours();
  const by = await countBy(ReturnCase, match);
  const overdue = await ReturnCase.countDocuments({ ...match, status: 'requested', createdAt: { $lt: hoursAgo(hours) } });
  const [refunded] = await ReturnCase.aggregate([
    { $match: { ...match, status: 'refunded' } },
    { $group: { _id: null, amount: { $sum: '$refundAmount' } } },
  ]);
  return {
    total: total(by),
    awaitingDecision: by.requested || 0,
    overdue,
    inProgress: sum(by, RETURN_IN_PROGRESS),
    awaitingRefund: by.received || 0,
    refunded: by.refunded || 0,
    refundedAmount: Math.round((refunded?.amount || 0) * 100) / 100,
  };
};
const sellerReturns = (sellerId) => returnsFor({ seller: oid(sellerId) });

const complaintsFor = async (match) => {
  const hours = await platformSettingsService.getComplaintSlaHours();
  const by = await countBy(Complaint, match);
  const overdue = await Complaint.countDocuments({ ...match, status: 'open', createdAt: { $lt: hoursAgo(hours) } });
  return { total: total(by), open: by.open || 0, escalated: by.escalated || 0, overdue, resolved: by.resolved || 0 };
};
const sellerComplaints = (sellerId) => complaintsFor({ seller: oid(sellerId) });

// ---- admin ------------------------------------------------------------------

// "Orders in state X" = orders with at least one seller sub-order in X — the
// same meaning the Orders screen's status tabs use.
const distinctOrders = async (statuses) => {
  const [r] = await SellerOrder.aggregate([{ $match: { status: { $in: statuses } } }, { $group: { _id: '$order' } }, { $count: 'n' }]);
  return r ? r.n : 0;
};

const adminOrders = async () => {
  const [all, toDispatch, inTransit, delivered, attention] = await Promise.all([
    Order.countDocuments(),
    distinctOrders(['pending', 'processing']),
    distinctOrders(IN_TRANSIT),
    distinctOrders(['delivered']),
    distinctOrders(['failed_delivery', 'rto']),
  ]);
  return { total: all, toDispatch, inTransit, delivered, needsAttention: attention };
};

const adminUsers = async () => {
  const base = { role: 'user' };
  const [all, blocked, fresh, unverified] = await Promise.all([
    User.countDocuments(base),
    User.countDocuments({ ...base, isActive: false }),
    User.countDocuments({ ...base, createdAt: { $gte: daysAgo(30) } }),
    User.countDocuments({ ...base, emailVerified: { $ne: true } }),
  ]);
  return { total: all, active: all - blocked, blocked, newLast30Days: fresh, unverified };
};

const adminBrands = async () => {
  const by = await countBy(Brand, {}, 'verificationStatus');
  const curated = await Brand.countDocuments({ isCurated: true });
  return { total: total(by), awaitingReview: sum(by, ['pending', 'under_review']), verified: by.verified || 0, rejected: by.rejected || 0, curated };
};

const adminBrandLeads = async () => {
  const by = await countBy(BrandLead);
  const highPotential = await BrandLead.countDocuments({ potential: 'high', status: { $nin: ['rejected', 'live'] } });
  const closed = sum(by, ['rejected', 'live']);
  return { total: total(by), inPipeline: total(by) - closed, live: by.live || 0, highPotential };
};

const adminCollections = async () => {
  const [all, active, auto] = await Promise.all([
    Collection.countDocuments(),
    Collection.countDocuments({ isActive: true }),
    Collection.countDocuments({ type: 'rule' }),
  ]);
  return { total: all, active, inactive: all - active, ruleBased: auto };
};

const adminCoupons = async () => {
  const now = new Date();
  const [all, activeNow, redeemed] = await Promise.all([
    Coupon.countDocuments(),
    Coupon.countDocuments({
      isActive: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
        { $or: [{ usageLimit: null }, { usageLimit: 0 }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
      ],
    }),
    Coupon.aggregate([{ $group: { _id: null, n: { $sum: '$usedCount' } } }]),
  ]);
  return { total: all, activeNow, unavailable: all - activeNow, redemptions: redeemed[0]?.n || 0 };
};

const adminReviews = async () => {
  const by = await countBy(Review);
  const [avg] = await Review.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: null, avg: { $avg: '$rating' } } }]);
  return { total: total(by), averageRating: avg ? Math.round(avg.avg * 10) / 10 : 0, pending: by.pending || 0, approved: by.approved || 0, rejected: by.rejected || 0 };
};

const adminReturns = () => returnsFor({});
const adminComplaints = () => complaintsFor({});

// Seller support tickets. "Overdue" = still waiting for the platform's first reply past the target.
const ticketsFor = async (match) => {
  const hours = await platformSettingsService.getTicketFirstResponseHours();
  const by = await countBy(SupportTicket, match);
  const overdue = await SupportTicket.countDocuments({ ...match, status: 'open', firstResponseAt: { $exists: false }, createdAt: { $lt: hoursAgo(hours) } });
  const unassigned = await SupportTicket.countDocuments({ ...match, status: { $in: ['open', 'awaiting_seller'] }, assignedTo: { $exists: false } });
  return { total: total(by), open: by.open || 0, awaitingSeller: by.awaiting_seller || 0, resolved: (by.resolved || 0) + (by.closed || 0), overdue, unassigned };
};
const sellerTickets = (sellerId) => ticketsFor({ seller: oid(sellerId) });
const adminTickets = () => ticketsFor({});

// One call for the admin dashboard's "needs your attention" list — everything an
// admin can act on right now, composed from the same definitions the individual
// screens use so a number here always matches the screen it links to.
const adminAttention = async () => {
  const [productsPending, sellersPending, sellersFlagged, brands, returns, complaints, orders, tickets] = await Promise.all([
    Product.countDocuments({ status: 'pending' }),
    User.countDocuments({ role: 'seller', sellerStatus: 'pending' }),
    SellerProfile.countDocuments({ 'slaRecord.flaggedForReview': true }),
    adminBrands(),
    adminReturns(),
    adminComplaints(),
    adminOrders(),
    adminTickets(),
  ]);
  return {
    productsPending,
    sellersPending,
    sellersFlagged,
    brandsAwaitingReview: brands.awaitingReview,
    returnsAwaitingRefund: returns.awaitingRefund,
    returnsOverdue: returns.overdue,
    complaintsOverdue: complaints.overdue,
    complaintsEscalated: complaints.escalated,
    ticketsOpen: tickets.open,
    ticketsOverdue: tickets.overdue,
    ordersToDispatch: orders.toDispatch,
    ordersNeedingAttention: orders.needsAttention,
  };
};

const SELLER = { sales: sellerSales, orders: sellerOrders, inventory: sellerInventory, returns: sellerReturns, complaints: sellerComplaints, tickets: sellerTickets };
const ADMIN = {
  attention: adminAttention,
  orders: adminOrders,
  users: adminUsers,
  brands: adminBrands,
  'brand-leads': adminBrandLeads,
  collections: adminCollections,
  coupons: adminCoupons,
  reviews: adminReviews,
  returns: adminReturns,
  complaints: adminComplaints,
  tickets: adminTickets,
};

module.exports = { SELLER, ADMIN };
