const ticketService = require('../services/ticketService');

const actor = (req) => ({ user: req.user, userType: req.userType });
const handle = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: await fn(req) });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  // seller
  create: handle((req) => ticketService.create(req.user, req.body), 201),
  listMine: handle((req) => ticketService.listForSeller(req.user._id, req.query)),
  close: handle((req) => ticketService.close(req.params.id, actor(req))),
  reopen: handle((req) => ticketService.reopen(req.params.id, actor(req), req.body.reason)),
  // shared (the service scopes who may see / post)
  getOne: handle((req) => ticketService.getForActor(req.params.id, actor(req))),
  addMessage: handle((req) => ticketService.addMessage(req.params.id, actor(req), req.body.message, { internal: req.body.internal === true })),
  // admin
  listAll: handle((req) => ticketService.listForAdmin(req.query)),
  update: handle((req) => ticketService.adminUpdate(req.params.id, actor(req), { priority: req.body.priority, assign: req.body.assign })),
  resolve: handle((req) => ticketService.resolve(req.params.id, actor(req), req.body.resolution)),
};
