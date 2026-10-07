const express = require('express');
const router = express.Router();
const couponController = require('../controllers/couponController');
const { validate } = require('../middleware/validation');
const { couponSchema, couponUpdateSchema } = require('../utils/orderValidation');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');

// A seller's own promotions — `seller` is always the authenticated seller,
// never accepted from the request body (see controllers/couponController.js).
const sellerOnly = [authenticate, authorize('seller'), requireApprovedSeller];

router.get('/', ...sellerOnly, couponController.getMyCoupons);
router.post('/', ...sellerOnly, validate(couponSchema), couponController.createMyCoupon);
router.put('/:id', ...sellerOnly, validate(couponUpdateSchema), couponController.updateMyCoupon);
router.delete('/:id', ...sellerOnly, couponController.deleteMyCoupon);

module.exports = router;
