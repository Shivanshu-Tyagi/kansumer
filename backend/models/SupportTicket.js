const mongoose = require('mongoose');

/**
 * SupportTicket — a seller asking the platform (admin) for help: a payout that looks wrong, a listing
 * that won't save, an account question. Distinct from Complaint, which is a customer against a seller.
 *
 * Status flow
 *   open             waiting for the platform (new, or the seller just replied)
 *   awaiting_seller  the platform replied and is waiting for the seller
 *   resolved         the platform says it is sorted; the seller may reopen for a limited time
 *   closed           finished: the seller closed it, or it stayed resolved with no reply
 *
 * `isOverdue` is computed on read (open, no platform reply yet, older than the configured first-response
 * target), like Complaint.isOverdue: there is no background job that flips it.
 */
const CATEGORIES = ['payments', 'orders_shipping', 'listing', 'returns_refunds', 'account', 'technical', 'other'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const STATUSES = ['open', 'awaiting_seller', 'resolved', 'closed'];

const messageSchema = new mongoose.Schema(
  {
    authorType: { type: String, enum: ['seller', 'admin'], required: true },
    author: { type: mongoose.Schema.Types.ObjectId },
    authorName: { type: String },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    // Notes between admins. Never sent to, or shown to, the seller.
    internal: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, unique: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    category: { type: String, enum: CATEGORIES, required: true },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },

    // Optional context the seller can point at; the admin sees it without asking for it
    relatedOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerOrder' },
    relatedProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },

    status: { type: String, enum: STATUSES, default: 'open', index: true },
    messages: { type: [messageSchema], default: [] },

    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    firstResponseAt: { type: Date },
    lastActivityAt: { type: Date, default: Date.now },
    resolution: { type: String, trim: true, maxlength: 2000 },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    reopenCount: { type: Number, default: 0 },
    reopenedAt: { type: Date },
  },
  { timestamps: true },
);

supportTicketSchema.index({ status: 1, lastActivityAt: -1 });

supportTicketSchema.statics.CATEGORIES = CATEGORIES;
supportTicketSchema.statics.PRIORITIES = PRIORITIES;
supportTicketSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
