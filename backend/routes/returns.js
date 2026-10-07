const express = require('express');
const router = express.Router();
const controller = require('../controllers/returnController');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Customer: my own return requests, and reading any single case I'm party to
// (loadForActor scopes this — customer/owning seller/admin only). Creating
// one still goes through POST /api/orders/:id/return (see routes/orders.js).
router.get('/', authenticate, controller.getMine);
router.get('/admin/all', ...adminOnly, controller.getAllForAdmin);
router.get('/:id', authenticate, controller.getOne);

// The refund decision is platform-controlled, not the seller's to make
// (see architecture spec §16) — approve/reject and receive-inspection are
// the seller's own calls and live under routes/sellerReturns.js instead.
router.post('/:id/refund', ...adminOnly, controller.processRefund);

// Admin taking over an overdue (or otherwise stuck) case — see ReturnCase.isOverdue.
router.patch('/:id/escalate', ...adminOnly, controller.escalateReturn);

module.exports = router;
