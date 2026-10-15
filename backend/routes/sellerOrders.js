const express = require('express');
const router = express.Router();
const controller = require('../controllers/sellerOrderController');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { updateSellerOrderStatusSchema } = require('../utils/orderValidation');

// A seller's own sub-orders — split out of the shared parent Order so that
// one seller in a multi-vendor cart can never see or act on another
// seller's items, status, or shipment (see models/SellerOrder.js).
const sellerOnly = [authenticate, authorize('seller'), requireApprovedSeller];
const sellerOrAdmin = [authenticate, authorize('seller', 'admin', 'superadmin'), requireApprovedSeller];

router.get('/', ...sellerOnly, controller.getMine);
router.get('/export', ...sellerOnly, controller.exportMine);
router.get('/:id', ...sellerOrAdmin, controller.getOne);
router.patch('/:id/status', ...sellerOrAdmin, validate(updateSellerOrderStatusSchema), controller.updateStatus);
router.post('/:id/shipment', ...sellerOrAdmin, controller.createShipment);
router.post('/:id/retry-awb', ...sellerOrAdmin, controller.retryAwb);
router.get('/:id/track', ...sellerOrAdmin, controller.trackShipment);

module.exports = router;
