const express = require('express');
const router = express.Router();
const controller = require('../controllers/complaintController');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Customer: raise a complaint against one seller order, and read my own
router.post('/', authenticate, controller.create);
router.get('/', authenticate, controller.getMine);
router.get('/admin/all', ...adminOnly, controller.getAllForAdmin);
router.get('/:id', authenticate, controller.getOne);

// The message thread is shared by customer/seller/admin — loadForActor in
// complaintService scopes who's allowed to post (see there for the checks)
router.post('/:id/messages', authenticate, controller.addMessage);
router.post('/:id/reopen', authenticate, controller.reopen);

// Escalation is admin-only — a seller resolving their own complaint doesn't
// need "escalation", it needs PATCH .../resolve on routes/sellerComplaints.js
router.patch('/:id/escalate', ...adminOnly, controller.escalate);
router.patch('/:id/resolve', ...adminOnly, controller.resolve);

module.exports = router;
