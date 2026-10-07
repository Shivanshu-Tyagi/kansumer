const express = require('express');
const router = express.Router();
const controller = require('../controllers/complaintController');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');

// A seller only ever sees/acts on complaints against their own SellerOrders
// (enforced in complaintService.loadForActor) — admin can act on any too.
const sellerOnly = [authenticate, authorize('seller'), requireApprovedSeller];
const sellerOrAdmin = [authenticate, authorize('seller', 'admin', 'superadmin'), requireApprovedSeller];

router.get('/', ...sellerOnly, controller.getMineAsSeller);
router.patch('/:id/resolve', ...sellerOrAdmin, controller.resolve);

module.exports = router;
