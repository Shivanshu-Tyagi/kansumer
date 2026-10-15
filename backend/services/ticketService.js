const SupportTicket = require('../models/SupportTicket');
const SellerOrder = require('../models/SellerOrder');
const Product = require('../models/Product');
const Counter = require('../models/Counter');
const platformSettingsService = require('./platformSettingsService');
const mailService = require('./mailService');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const MIN_SUBJECT = 5;
const MIN_TEXT = 10;
const MAX_LIVE_TICKETS = 5; // a seller can have this many unresolved tickets at once
const REOPEN_WITHIN_DAYS = 7;
const MAX_REOPENS = 2;
const LIVE = ['open', 'awaiting_seller'];
const SELLER_PRIORITIES = ['low', 'normal', 'high']; // 'urgent' is the platform's call

const isAdminType = (userType) => userType === 'admin' || userType === 'superadmin';
const POPULATE = [
  { path: 'seller', select: 'name businessName email phone' },
  { path: 'relatedOrder', select: 'order status', populate: { path: 'order', select: 'orderNumber' } },
  { path: 'relatedProduct', select: 'title sku' },
  { path: 'assignedTo', select: 'name email' },
];

/* ------------------------------ presentation ------------------------------ */

const decorate = (ticket, firstResponseHours) => {
  const plain = ticket.toObject ? ticket.toObject() : ticket;
  const waitingSince = new Date(plain.reopenedAt || plain.createdAt).getTime();
  const overdue = plain.status === 'open' && !plain.firstResponseAt && (Date.now() - waitingSince) / 36e5 > firstResponseHours;
  const canReopen =
    plain.status === 'resolved' &&
    plain.reopenCount < MAX_REOPENS &&
    !!plain.resolvedAt &&
    Date.now() - new Date(plain.resolvedAt).getTime() <= REOPEN_WITHIN_DAYS * 24 * 3600 * 1000;
  return { ...plain, isOverdue: overdue, canReopen };
};

/** What the seller may see: no internal notes, no who-is-handling-it. */
const forSeller = (decorated) => {
  const { assignedTo, ...rest } = decorated;
  return { ...rest, messages: decorated.messages.filter((m) => !m.internal) };
};

const present = async (tickets, viewer) => {
  const hours = await platformSettingsService.getTicketFirstResponseHours();
  const list = [].concat(tickets).map((t) => decorate(t, hours));
  const out = viewer === 'seller' ? list.map(forSeller) : list;
  return Array.isArray(tickets) ? out : out[0];
};

const load = (id) => SupportTicket.findById(id).populate(POPULATE);

const nextNumber = async () => `TKT-${String(await Counter.next('support_ticket')).padStart(6, '0')}`;

const notifyAdmin = (key, ticket, seller, extra = {}) =>
  mailService.notifyAsync(key, {
    data: { ticket: { number: ticket.ticketNumber, subject: ticket.subject, category: ticket.category, priority: ticket.priority }, seller: { name: seller.businessName || seller.name, email: seller.email }, ...extra },
  });

const notifySeller = (key, ticket, seller, extra = {}) => {
  if (!seller?.email) return;
  mailService.notifyAsync(key, {
    to: seller.email,
    toName: seller.name,
    data: { ticket: { number: ticket.ticketNumber, subject: ticket.subject }, user: { name: seller.name, email: seller.email }, ...extra },
  });
};

/* --------------------------------- seller ---------------------------------- */

const create = async (seller, body) => {
  const { category, subject, description, relatedOrderId, relatedProductId } = body || {};
  if (!SupportTicket.CATEGORIES.includes(category)) throw httpError('Choose what your ticket is about', 400);
  const title = String(subject || '').trim();
  const text = String(description || '').trim();
  if (title.length < MIN_SUBJECT) throw httpError(`Give your ticket a short subject (at least ${MIN_SUBJECT} characters)`, 400);
  if (text.length < MIN_TEXT) throw httpError(`Describe the problem in at least ${MIN_TEXT} characters so we can help`, 400);
  const priority = SELLER_PRIORITIES.includes(body.priority) ? body.priority : 'normal';

  // Keeps the queue usable: finish or close existing tickets before opening more
  const live = await SupportTicket.countDocuments({ seller: seller._id, status: { $in: LIVE } });
  if (live >= MAX_LIVE_TICKETS) {
    throw httpError(`You already have ${MAX_LIVE_TICKETS} open tickets. Please wait for a reply or close one before raising another.`, 409);
  }

  let relatedOrder;
  if (relatedOrderId) {
    relatedOrder = await SellerOrder.findOne({ _id: relatedOrderId, seller: seller._id }).select('_id');
    if (!relatedOrder) throw httpError('That order is not one of yours', 400);
  }
  let relatedProduct;
  if (relatedProductId) {
    relatedProduct = await Product.findOne({ _id: relatedProductId, seller: seller._id }).select('_id');
    if (!relatedProduct) throw httpError('That product is not one of yours', 400);
  }

  const ticket = await SupportTicket.create({
    ticketNumber: await nextNumber(),
    seller: seller._id,
    category,
    priority,
    subject: title,
    description: text,
    relatedOrder: relatedOrder?._id,
    relatedProduct: relatedProduct?._id,
  });

  notifyAdmin('admin_new_ticket', ticket, seller, { description: text });
  notifySeller('seller_ticket_received', ticket, seller);
  return present(await load(ticket._id), 'seller');
};

const listForSeller = async (sellerId, query = {}) => {
  const filter = { seller: sellerId };
  if (SupportTicket.STATUSES.includes(query.status)) filter.status = query.status;
  const tickets = await SupportTicket.find(filter).populate(POPULATE).sort({ lastActivityAt: -1 }).limit(200);
  return present(tickets, 'seller');
};

/* ---------------------------------- shared --------------------------------- */

const getForActor = async (id, actor) => {
  const ticket = await load(id);
  if (!ticket) throw httpError('Ticket not found', 404);
  if (isAdminType(actor.userType)) return present(ticket, 'admin');
  if (actor.userType === 'seller' && String(ticket.seller._id) === String(actor.user._id)) return present(ticket, 'seller');
  throw httpError('Ticket not found', 404); // never reveal another seller's ticket
};

const addMessage = async (id, actor, message, { internal = false } = {}) => {
  const ticket = await load(id);
  if (!ticket) throw httpError('Ticket not found', 404);
  const admin = isAdminType(actor.userType);
  if (!admin && !(actor.userType === 'seller' && String(ticket.seller._id) === String(actor.user._id))) throw httpError('Ticket not found', 404);

  const text = String(message || '').trim();
  if (!text) throw httpError('Write a message first', 400);
  if (internal && !admin) throw httpError('Only the platform team can add internal notes', 403);

  if (!internal) {
    if (ticket.status === 'closed') throw httpError('This ticket is closed. Please raise a new one.', 409);
    if (ticket.status === 'resolved' && !admin) throw httpError('This ticket is resolved. Reopen it if the problem is not fixed.', 409);
    if (ticket.status === 'resolved' && admin) throw httpError('This ticket is already resolved', 409);
  }

  ticket.messages.push({ authorType: admin ? 'admin' : 'seller', author: actor.user._id, authorName: actor.user.name, message: text, internal });
  if (!internal) {
    ticket.lastActivityAt = new Date();
    if (admin) {
      ticket.status = 'awaiting_seller';
      if (!ticket.firstResponseAt) ticket.firstResponseAt = new Date();
      if (!ticket.assignedTo) ticket.assignedTo = actor.user._id; // whoever answers first owns it
    } else {
      ticket.status = 'open';
    }
  }
  await ticket.save();

  if (!internal) {
    if (admin) notifySeller('seller_ticket_reply', ticket, ticket.seller, { message: text });
    else notifyAdmin('admin_ticket_reply', ticket, ticket.seller, { message: text });
  }
  return present(await load(id), admin ? 'admin' : 'seller');
};

/* ---------------------------------- seller --------------------------------- */

const close = async (id, actor) => {
  const ticket = await load(id);
  if (!ticket || actor.userType !== 'seller' || String(ticket.seller._id) !== String(actor.user._id)) throw httpError('Ticket not found', 404);
  if (ticket.status === 'closed') throw httpError('This ticket is already closed', 409);
  ticket.status = 'closed';
  ticket.closedAt = new Date();
  ticket.lastActivityAt = new Date();
  await ticket.save();
  return present(ticket, 'seller');
};

const reopen = async (id, actor, reason) => {
  const ticket = await load(id);
  if (!ticket || actor.userType !== 'seller' || String(ticket.seller._id) !== String(actor.user._id)) throw httpError('Ticket not found', 404);
  if (ticket.status !== 'resolved') throw httpError('Only a resolved ticket can be reopened', 409);
  if (Date.now() - new Date(ticket.resolvedAt).getTime() > REOPEN_WITHIN_DAYS * 24 * 3600 * 1000) {
    throw httpError(`A ticket can only be reopened within ${REOPEN_WITHIN_DAYS} days of being resolved. Please raise a new one.`, 409);
  }
  if (ticket.reopenCount >= MAX_REOPENS) throw httpError('This ticket has been reopened the maximum number of times. Please raise a new one.', 409);
  const why = String(reason || '').trim();
  if (why.length < 5) throw httpError('Tell us what is still wrong', 400);

  const live = await SupportTicket.countDocuments({ seller: actor.user._id, status: { $in: LIVE } });
  if (live >= MAX_LIVE_TICKETS) throw httpError(`You already have ${MAX_LIVE_TICKETS} open tickets. Close one first.`, 409);

  ticket.status = 'open';
  ticket.reopenCount += 1;
  ticket.reopenedAt = new Date();
  ticket.lastActivityAt = new Date();
  ticket.firstResponseAt = undefined; // the platform owes a fresh response
  ticket.resolvedAt = undefined;
  ticket.resolution = undefined;
  ticket.messages.push({ authorType: 'seller', author: actor.user._id, authorName: actor.user.name, message: `Reopened: ${why}` });
  await ticket.save();
  notifyAdmin('admin_ticket_reply', ticket, ticket.seller, { message: `Reopened: ${why}` });
  return present(ticket, 'seller');
};

/* ----------------------------------- admin --------------------------------- */

const listForAdmin = async (query = {}) => {
  const filter = {};
  if (SupportTicket.STATUSES.includes(query.status)) filter.status = query.status;
  if (SupportTicket.CATEGORIES.includes(query.category)) filter.category = query.category;
  if (SupportTicket.PRIORITIES.includes(query.priority)) filter.priority = query.priority;
  if (query.assigned === 'unassigned') filter.assignedTo = { $exists: false };
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 200));
  const tickets = await SupportTicket.find(filter).populate(POPULATE).sort({ lastActivityAt: -1 }).limit(limit);
  return present(tickets, 'admin');
};

const adminUpdate = async (id, actor, { priority, assign }) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);
  const ticket = await load(id);
  if (!ticket) throw httpError('Ticket not found', 404);
  if (priority !== undefined) {
    if (!SupportTicket.PRIORITIES.includes(priority)) throw httpError('Invalid priority', 400);
    ticket.priority = priority;
  }
  if (assign === 'me') ticket.assignedTo = actor.user._id;
  else if (assign === null) ticket.assignedTo = undefined;
  await ticket.save();
  return present(await load(id), 'admin');
};

const resolve = async (id, actor, note) => {
  if (!isAdminType(actor.userType)) throw httpError('Not authorized to perform this action', 403);
  const ticket = await load(id);
  if (!ticket) throw httpError('Ticket not found', 404);
  if (ticket.status === 'resolved' || ticket.status === 'closed') throw httpError('This ticket is already finished', 409);
  const text = String(note || '').trim();
  if (text.length < 3) throw httpError('Say what was done to resolve it', 400);

  ticket.status = 'resolved';
  ticket.resolution = text;
  ticket.resolvedAt = new Date();
  ticket.lastActivityAt = new Date();
  if (!ticket.firstResponseAt) ticket.firstResponseAt = new Date();
  if (!ticket.assignedTo) ticket.assignedTo = actor.user._id;
  await ticket.save();
  notifySeller('seller_ticket_resolved', ticket, ticket.seller, { resolution: text });
  return present(await load(id), 'admin');
};

module.exports = { create, listForSeller, listForAdmin, getForActor, addMessage, close, reopen, adminUpdate, resolve, LIVE, MAX_LIVE_TICKETS };
