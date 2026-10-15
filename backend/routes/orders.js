const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { validate } = require('../middleware/validation');
const { createOrderSchema, applyCouponSchema } = require('../utils/orderValidation');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/', authenticate, validate(createOrderSchema), orderController.createOrder);
router.get('/', authenticate, orderController.getUserOrders);
router.get('/export', authenticate, authorize('admin', 'superadmin'), orderController.exportAllOrders);
router.get('/all', authenticate, authorize('admin', 'superadmin'), orderController.getAllOrders);
router.post('/apply-coupon', authenticate, validate(applyCouponSchema), orderController.applyCoupon);

// Shipment tracking always requires the caller to be allowed to view the order.
// Fulfilment itself (status, shipment creation) now happens per seller sub-order
// — see routes/sellerOrders.js — since one order can span several sellers.
router.get('/track/:shipmentId', authenticate, orderController.trackShipment);
router.get('/:id/track', authenticate, orderController.trackOrder);

router.get('/:id', authenticate, orderController.getOrderById);

router.post('/:id/cancel', authenticate, orderController.cancelOrder);
router.post('/:id/admin-cancel', authenticate, authorize('admin', 'superadmin'), orderController.adminCancelOrder);
router.post('/:id/return', authenticate, orderController.requestReturn);

module.exports = router;
