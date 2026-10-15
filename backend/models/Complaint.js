const mongoose = require('mongoose');

/**
 * Complaint
 * Tied to one seller sub-order — same isolation principle as returns and
 * orders: a complaint about one seller is that seller's problem, never
 * visible to another seller in the same checkout. A lightweight message
 * thread lets the customer, seller and admin talk in one place instead of
 * going around the platform (see architecture spec §19).
 *
 * Escalation is admin-driven, not automatic — there's no background job in
 * this codebase to flip status on a timer. `isOverdue` is computed on read
 * (open longer than PlatformSettings.complaintSlaHours) so admin can see
 * and act on stale complaints without needing a cron.
 */
const CATEGORIES = ['product_quality', 'delivery_delay', 'wrong_item', 'seller_unresponsive', 'other'];
const STATUSES = ['open', 'escalated', 'resolved'];

const messageSchema = new mongoose.Schema(
  {
    authorType: { type: String, enum: ['customer', 'seller', 'admin'], required: true },
    author: { type: mongoose.Schema.Types.ObjectId, refPath: 'messages.authorModel' },
    authorModel: { type: String, enum: ['User', 'Admin'] },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const complaintSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    sellerOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerOrder', required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    category: { type: String, enum: CATEGORIES, default: 'other' },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: STATUSES, default: 'open' },

    messages: { type: [messageSchema], default: [] },

    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    resolution: { type: String, trim: true },
    resolvedAt: { type: Date },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId },
    // First reply from the seller or admin — how long the customer waited to hear anything
    firstResponseAt: { type: Date },
    // A customer who isn't satisfied can reopen a resolved complaint (limited, see complaintService.reopen).
    // The overdue clock restarts from the reopening, not from the original complaint.
    reopenCount: { type: Number, default: 0 },
    reopenedAt: { type: Date },
  },
  { timestamps: true },
);

complaintSchema.statics.CATEGORIES = CATEGORIES;
complaintSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('Complaint', complaintSchema);
