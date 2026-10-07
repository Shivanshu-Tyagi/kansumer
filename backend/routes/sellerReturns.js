const express = require('express');
const router = express.Router();
const controller = require('../controllers/returnController');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');

// A seller only ever sees/acts on return requests against their own
// SellerOrders (enforced in returnService.loadForActor) — admin can act on
// any of them too, same pattern as routes/sellerOrders.js.
const sellerOnly = [authenticate, authorize('seller'), requireApprovedSeller];
const sellerOrAdmin = [authenticate, authorize('seller', 'admin', 'superadmin'), requireApprovedSeller];

router.get('/', ...sellerOnly, controller.getMineAsSeller);
router.patch('/:id/review', ...sellerOrAdmin, controller.reviewReturn);
router.post('/:id/schedule-pickup', ...sellerOrAdmin, controller.scheduleReturnPickup);
router.patch('/:id/pickup-status', ...sellerOrAdmin, controller.advancePickupStatus);
router.patch('/:id/received', ...sellerOrAdmin, controller.markReceived);

module.exports = router;
