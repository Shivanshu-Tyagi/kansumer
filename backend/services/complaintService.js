const Complaint = require('../models/Complaint');
const SellerOrder = require('../models/SellerOrder');
const Order = require('../models/Order');
const User = require('../models/User');
const platformSettingsService = require('./platformSettingsService');
const mailService = require('./mailService');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const MIN_DESCRIPTION = 10;
const REOPEN_WITHIN_DAYS = 7;
const MAX_REOPENS = 2;

const isAdminType = (userType) => userType === 'admin' || userType === 'superadmin';

const isOverdue = (c, slaHours) => {
  const since = new Date(c.reopenedAt || c.createdAt).getTime();
  return c.status === 'open' && (Date.now() - since) / (1000 * 60 * 60) > slaHours;
};

/** Open longer than the configured SLA with no resolution — admin's cue to step in. */
const withOverdue = async (complaint) => {
  const slaHours = await platformSettingsService.getComplaintSlaHours();
  const plain = complaint.toObject ? complaint.toObject() : complaint;
  return { ...plain, isOverdue: isOverdue(plain, slaHours) };
};

const withOverdueMany = async (complaints) => {
  const slaHours = await platformSettingsService.getComplaintSlaHours();
  return complaints.map((c) => {
    const plain = c.toObject ? c.toObject() : c;
    return { ...plain, isOverdue: isOverdue(plain, slaHours) };
  });
};

/** Customer raises a complaint against one seller's part of an order they own. */
const create = async (customerId, { sellerOrderId, category, description }) => {
  const sellerOrder = await SellerOrder.findOne({ _id: sellerOrderId, order: { $exists: true } });
  if (!sellerOrder) throw httpError('Order not found', 404);

  const order = await Order.findOne({ _id: sellerOrder.order, userId: customerId });
  if (!order) throw httpError('Order not found', 404);

  if (category && !Complaint.CATEGORIES.includes(category)) throw httpError('Choose a valid complaint category', 400);
  const text = String(description || '').trim();
  if (text.length < MIN_DESCRIPTION) throw httpError(`Please describe the problem in at least ${MIN_DESCRIPTION} characters`, 400);
  // One live complaint per seller order: a second one just splits the conversation
  const existing = await Complaint.findOne({ sellerOrder: sellerOrder._id, customer: customerId, status: { $in: ['open', 'escalated'] } }).select('_id');
  if (existing) throw httpError('You already have an open complaint for this order. Add your details to it instead.', 409);

  const complaint = await Complaint.create({
    order: order._id,
    sellerOrder: sellerOrder._id,
    customer: customerId,
    seller: sellerOrder.seller,
    category: category || 'other',
    description: text,
  });

  const customer = await User.findById(customerId).select('name email').lean();
  if (customer?.email) {
    mailService.notifyAsync('complaint_received', {
      to: customer.email,
      toName: customer.name,
      data: { ...mailService.orderContext(order, sellerOrder.items), user: { name: customer.name, email: customer.email }, category: complaint.category, description },
    });
  }

  const seller = await User.findById(sellerOrder.seller).select('name email').lean();
  if (seller?.email) {
    mailService.notifyAsync('seller_new_complaint', {
      to: seller.email,
      toName: seller.name,
      data: { ...mailService.orderContext(order, sellerOrder.items), user: { name: seller.name, email: seller.email }, category: complaint.category, description },
    });
  }

  return withOverdue(complaint);
};

const loadForActor = async (id, actor) => {
  const complaint = await Complaint.findById(id)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');
  if (!complaint) throw httpError('Complaint not found', 404);

  if (isAdminType(actor.userType)) return withOverdue(complaint);
  if (actor.userType === 'seller' && String(complaint.seller._id) === String(actor.user._id)) return withOverdue(complaint);
  if (String(complaint.customer._id) === String(actor.user._id)) return withOverdue(complaint);
  throw httpError('Complaint not found', 404);
};

const getMineAsCustomer = async (customerId) => {
  const complaints = await Complaint.find({ customer: customerId })
    .populate('order', 'orderNumber')
    .populate('seller', 'name businessName')
    .sort({ createdAt: -1 });
  return withOverdueMany(complaints);
};

const getMineAsSeller = async (sellerId, query = {}) => {
  const filter = { seller: sellerId };
  if (query.status) filter.status = query.status;
  const complaints = await Complaint.find(filter)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .sort({ createdAt: -1 });
  return withOverdueMany(complaints);
};

const getAllForAdmin = async (query = {}) => {
  const { page = 1, limit = 20, status } = query;
  const filter = {};
  if (status) filter.status = status;

  const total = await Complaint.countDocuments(filter);
  const complaints = await Complaint.find(filter)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  return {
    complaints: await withOverdueMany(complaints),
    pagination: { total, page: parseInt(page), pages: Math.ceil(total / limit), limit: parseInt(limit) },
  };
};

const addMessage = async (id, actor, message) => {
  const complaint = await Complaint.findById(id)
    .populate(
      'order',
      'orderNumber shippingAddress createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount',
    )
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');
  if (!complaint) throw httpError('Complaint not found', 404);

  let authorType;
  let authorModel;
  if (isAdminType(actor.userType)) {
    authorType = 'admin';
    authorModel = 'Admin';
  } else if (actor.userType === 'seller' && String(complaint.seller._id) === String(actor.user._id)) {
    authorType = 'seller';
    authorModel = 'User';
  } else if (String(complaint.customer._id) === String(actor.user._id)) {
    authorType = 'customer';
    authorModel = 'User';
  } else {
    throw httpError('Complaint not found', 404);
  }

  if (complaint.status === 'resolved') throw httpError('This complaint is resolved. Reopen it if the problem is not fixed.', 409);
  if (!String(message || '').trim()) throw httpError('Write a message first', 400);

  complaint.messages.push({ authorType, author: actor.user._id, authorModel, message });
  if (authorType !== 'customer' && !complaint.firstResponseAt) complaint.firstResponseAt = new Date();
  await complaint.save();

  const notifyEmail = authorType === 'customer' ? complaint.seller?.email : complaint.customer?.email;
  const notifyName = authorType === 'customer' ? complaint.seller?.businessName || complaint.seller?.name : complaint.customer?.name;
  if (notifyEmail && authorType !== 'admin') {
    mailService.notifyAsync('complaint_new_message', {
      to: notifyEmail,
      toName: notifyName,
      data: { ...mailService.orderContext(complaint.order), user: { name: notifyName, email: notifyEmail }, message },
    });
  }

  return withOverdue(complaint);
};

/** Seller or admin resolves the complaint. */
const resolve = async (id, actor, resolution) => {
  // loadForActor already enforces permission and returns order/customer/seller
  // populated — this is the same class of bug fixed once already in
  // settlementService.markPayoutPaid: a client replacing this item in a list
  // from an unpopulated response would lose its display fields.
  await loadForActor(id, actor);
  const doc = await Complaint.findById(id)
    .populate(
      'order',
      'orderNumber shippingAddress createdAt paymentMethod paymentStatus totalAmount discountAmount couponCode shippingCost finalAmount',
    )
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');

  if (doc.status === 'resolved') throw httpError('This complaint is already resolved', 409);
  doc.status = 'resolved';
  if (!doc.firstResponseAt) doc.firstResponseAt = new Date();
  doc.resolution = resolution || '';
  doc.resolvedAt = new Date();
  doc.resolvedBy = actor.user._id;
  await doc.save();

  if (doc.customer?.email) {
    mailService.notifyAsync('complaint_resolved', {
      to: doc.customer.email,
      toName: doc.customer.name,
      data: { ...mailService.orderContext(doc.order), user: { name: doc.customer.name, email: doc.customer.email }, resolution: doc.resolution },
    });
  }

  return withOverdue(doc);
};

/** Admin pulls a complaint into active escalation (typically once it's overdue). */
const escalate = async (id, actor) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);
  const complaint = await Complaint.findById(id)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');
  if (!complaint) throw httpError('Complaint not found', 404);

  complaint.status = 'escalated';
  complaint.assignedTo = actor.user._id;
  await complaint.save();

  // Escalating used to change nothing the customer could see except the
  // status label on their own next page load — no notification went out at
  // all, so they had no way to know their complaint had moved without
  // checking back themselves.
  if (complaint.customer?.email) {
    mailService.notifyAsync('complaint_escalated', {
      to: complaint.customer.email,
      toName: complaint.customer.name,
      data: {
        ...mailService.orderContext(complaint.order),
        user: { name: complaint.customer.name, email: complaint.customer.email },
      },
    });
  }

  return withOverdue(complaint);
};

/** The customer says the problem is not fixed: back to open, once or twice, within a week of resolution. */
const reopen = async (id, actor, reason) => {
  const complaint = await Complaint.findById(id)
    .populate('order', 'orderNumber')
    .populate('customer', 'name email')
    .populate('seller', 'name businessName email');
  if (!complaint || actor.userType === 'seller' || isAdminType(actor.userType) || String(complaint.customer._id) !== String(actor.user._id)) {
    throw httpError('Complaint not found', 404);
  }
  if (complaint.status !== 'resolved') throw httpError('Only a resolved complaint can be reopened', 409);
  if (Date.now() - new Date(complaint.resolvedAt).getTime() > REOPEN_WITHIN_DAYS * 24 * 3600 * 1000) {
    throw httpError(`A complaint can only be reopened within ${REOPEN_WITHIN_DAYS} days of being resolved. Please raise a new one.`, 409);
  }
  if (complaint.reopenCount >= MAX_REOPENS) throw httpError('This complaint has been reopened the maximum number of times. Please contact support.', 409);
  const why = String(reason || '').trim();
  if (why.length < 5) throw httpError('Tell us what is still wrong', 400);

  complaint.status = 'open';
  complaint.reopenCount += 1;
  complaint.reopenedAt = new Date();
  complaint.resolvedAt = undefined;
  complaint.resolvedBy = undefined;
  complaint.resolution = undefined;
  complaint.messages.push({ authorType: 'customer', author: actor.user._id, authorModel: 'User', message: `Reopened: ${why}` });
  await complaint.save();

  if (complaint.seller?.email) {
    mailService.notifyAsync('complaint_new_message', {
      to: complaint.seller.email,
      toName: complaint.seller.businessName || complaint.seller.name,
      data: { ...mailService.orderContext(complaint.order), user: { name: complaint.seller.name, email: complaint.seller.email }, message: `Reopened: ${why}` },
    });
  }
  return withOverdue(complaint);
};

module.exports = {
  reopen,
  create,
  loadForActor,
  withOverdueMany,
  getMineAsCustomer,
  getMineAsSeller,
  getAllForAdmin,
  addMessage,
  resolve,
  escalate,
};
