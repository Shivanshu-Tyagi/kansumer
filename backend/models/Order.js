const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productTitle: {
    type: String
  },
  // Snapshot of the purchased variant (size / colour ...), when the product
  // is sold per-variant — so history stays right even if the seller later
  // edits or removes that variant.
  variantId: { type: mongoose.Schema.Types.ObjectId },
  variantLabel: { type: String },
  sku: { type: String },
  productImage: {
    type: String
  },
  quantity: {
    type: Number,
    required: true
  },
  price: {
    type: Number,
    required: true
  },
  total: {
    type: Number,
    required: true
  }
});

const orderSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  orderNumber: {
    type: String,
    unique: true
  },
  items: [orderItemSchema],
  totalAmount: {
    type: Number,
    required: true
  },
  discountAmount: {
    type: Number,
    default: 0
  },
  finalAmount: {
    type: Number,
    required: true
  },
  couponCode: {
    type: String
  },
  shippingAddress: {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    street: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    zipCode: { type: String, required: true },
    country: { type: String, default: 'India' }
  },
  paymentMethod: {
    type: String,
    enum: ['cod', 'online', 'card'],
    default: 'cod'
  },
  paymentStatus: {
    // 'partially_refunded'/'refunded' are set by returnService as sellerOrders
    // under this order finish refunding — 'refunded' only once ALL of them
    // have (see returnService.syncOrderPaymentStatus). Since there's no real
    // payment gateway yet (see architecture audit), this never actually
    // reaches 'paid' today — COD orders stay 'pending' throughout, which is
    // honest: nothing has actually verified payment was collected.
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'],
    default: 'pending'
  },
  paymentId: {
    type: String
  },
  // Per-seller status/shipment/tracking now live on SellerOrder (one per
  // seller in this order) — a multi-vendor cart can't share one status or
  // one shipment across sellers. `orderStatus` is still returned on the API
  // response (see orderService), computed from the child SellerOrders.
  shippingCost: {
    type: Number,
    default: 0
  },
  // Returns now live on ReturnCase, one per seller sub-order (see
  // models/ReturnCase.js) — a return is that seller's problem to review,
  // not a flag on the shared parent order.
  notes: {
    type: String
  },
  // Client-generated key for one checkout attempt (see orderService.createOrder).
  // A retry (network error, double-click) that resends the same key must
  // return the original order, never create a second one — enforced by the
  // unique index below, not just an application-level check.
  idempotencyKey: {
    type: String
  }
}, {
  timestamps: true
});

orderSchema.pre('save', function(next) {
  if (!this.orderNumber) {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    this.orderNumber = `ORD-${timestamp}-${random}`;
  }
  next();
});

// Covers the customer's own order history (filter by userId, sort newest
// first) — the standalone createdAt index below remains for admin's
// unfiltered "all orders" list.
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
// Partial, not sparse: a compound *sparse* index only skips a document when
// EVERY indexed field is missing, so with `userId` always present it would
// still index (and collide) every order that simply has no idempotencyKey —
// which is every order before this field existed, and every order from a
// caller that doesn't send one. A partial index correctly excludes any
// document where idempotencyKey isn't set, full stop.
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $exists: true } } },
);

module.exports = mongoose.model('Order', orderSchema);