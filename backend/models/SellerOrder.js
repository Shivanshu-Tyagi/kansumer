const mongoose = require('mongoose');

/**
 * SellerOrder
 * A customer checkout with products from N sellers creates one parent Order
 * plus N of these — one per seller, each with its own status, shipment and
 * payout. This is what makes multi-vendor carts actually isolated:
 * a seller can only ever see/act on their own SellerOrder, never the whole
 * Order (see services/sellerOrderService.js).
 */

const sellerOrderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productTitle: { type: String },
    variantId: { type: mongoose.Schema.Types.ObjectId },
    variantLabel: { type: String },
    sku: { type: String },
    productImage: { type: String },
    quantity: { type: Number, required: true },
    price: { type: Number, required: true },
    total: { type: Number, required: true },
    // Which warehouses this line's units were taken from, so a cancel or return puts them back in
    // the same place. Empty for products that don't track stock by warehouse.
    allocations: { type: [{ _id: false, locationId: String, quantity: Number }], default: undefined },
  },
  { _id: false },
);

// 'returned' is set once a ReturnCase against this order finishes refunding
// (see services/returnService.js) — distinct from 'cancelled', which only
// ever happens pre-shipment. 'in_transit', 'out_for_delivery', 'failed_delivery'
// and 'rto' are courier-reported states driven by the Shiprocket webhook
// (see sellerOrderService.applyCourierStatus) — a seller/admin can still set
// them manually as a correction, but in normal operation the courier is the
// one moving an order through these, not a dashboard click.
const STATUSES = [
  'pending',
  'processing',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'failed_delivery',
  'rto',
  'cancelled',
  'returned',
];

const sellerOrderSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [sellerOrderItemSchema], required: true },

    subtotal: { type: Number, required: true },
    // What this seller is owed for the order: the items' subtotal (no platform deduction).
    payableAmount: { type: Number, required: true },

    status: { type: String, enum: STATUSES, default: 'pending' },
    trackingId: { type: String },
    shipmentId: { type: String, index: true },
    // Populated once a courier is actually assigned to the shipment (a
    // separate Shiprocket API call from creating the shipment itself — see
    // shippingService.assignAWB). No AWB means no courier has picked this up
    // yet, regardless of what `status` says.
    awb: { type: String },
    courierName: { type: String },
    trackingUrl: { type: String },
    shippedAt: { type: Date },
    deliveredAt: { type: Date },
    cancelledAt: { type: Date },
    // Last time a Shiprocket webhook (or manual correction) changed `status`
    // — separate from `updatedAt`, which also moves on unrelated edits.
    lastCourierUpdateAt: { type: Date },

    // Which of the seller's SellerProfile.pickupLocations this ships from —
    // stamped from their default location at order-creation time (see
    // orderService.createOrder), and re-selectable up until shipment
    // creation (see sellerOrderService.createShipment). `pickupLocationName`
    // is a snapshot, not a live lookup: if the seller later renames or
    // deletes that location, this order still shows what it was called at
    // the time, same reasoning as the other snapshots on this document.
    //
    // IMPORTANT: this does NOT mean per-location inventory exists. Product
    // stock (Product.stock) is one global number for the seller's whole
    // catalog, regardless of how many pickup locations they have — this
    // field only records where a shipment physically originates from, not
    // which location's stock was decremented. Real per-location inventory
    // (deducting from a specific warehouse's count) is a larger feature the
    // architecture audit deliberately deferred; don't build against this
    // field assuming it exists.
    pickupLocationId: { type: String, default: null },
    pickupLocationName: { type: String, default: null },
    // True when this order's items could not all come from one warehouse: the seller must pack from
    // more than one place (see inventoryService.claimStock).
    fulfilmentSplit: { type: Boolean, default: false },

    // Stamped at creation from the seller's SellerProfile.agreement.sla.dispatchTimeDays
    // (see orderService.createOrder) — the clock starts at order placement,
    // not at "processing", so a seller who never even acknowledges an order
    // is exactly the case this is meant to catch. `slaViolatedAt` is set once
    // by the periodic sweep (see jobs/slaEnforcement.js) the first time it
    // notices this order is still undispatched past its deadline — a stored
    // fact ("the sweep caught this and notified/counted it"), separate from
    // whatever a live page load computes on the fly (see sellerOrderService
    // for the read-time isDispatchOverdue flag, which doesn't wait for the
    // sweep to tick).
    dispatchDeadline: { type: Date },
    // Snapshot of the return window (days after delivery) that applied when the
    // order was placed: the strictest window among this seller's items. Stamped
    // so a seller editing a product later can't change an existing customer's
    // right to return. Absent on older orders → falls back to the seller default.
    returnWindowDays: { type: Number, min: 0, max: 90 },
    slaViolatedAt: { type: Date },
  },
  { timestamps: true },
);

// Covers both `{seller,status}` filters and the common `getMine` shape that
// also sorts by createdAt (a compound index's leading fields serve either).
sellerOrderSchema.index({ seller: 1, status: 1, createdAt: -1 });
// The SLA sweep's exact query shape: undispatched orders whose deadline has
// passed and haven't been recorded as violated yet.
sellerOrderSchema.index({ status: 1, dispatchDeadline: 1, slaViolatedAt: 1 });
sellerOrderSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('SellerOrder', sellerOrderSchema);
