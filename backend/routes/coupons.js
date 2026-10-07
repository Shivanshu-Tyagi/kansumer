const express = require('express');
const router = express.Router();
const couponController = require('../controllers/couponController');
const { validate } = require('../middleware/validation');
const { couponSchema, couponUpdateSchema, applyCouponSchema } = require('../utils/orderValidation');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Customers may only check a specific code; they can never list coupons
router.post('/validate', authenticate, validate(applyCouponSchema), couponController.validateCoupon);

// Coupon management is admin only (listing exposes every active code)
router.post('/', ...adminOnly, validate(couponSchema), couponController.createCoupon);
router.get('/', ...adminOnly, couponController.getCoupons);
router.get('/:id', ...adminOnly, couponController.getCouponById);
router.put('/:id', ...adminOnly, validate(couponUpdateSchema), couponController.updateCoupon);
router.delete('/:id', ...adminOnly, couponController.deleteCoupon);

module.exports = router;
