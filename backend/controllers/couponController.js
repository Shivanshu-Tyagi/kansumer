const couponService = require('../services/couponService');

const createCoupon = async (req, res, next) => {
  try {
    const coupon = await couponService.createCoupon(req.body);
    res.status(201).json({
      success: true,
      data: coupon
    });
  } catch (error) {
    next(error);
  }
};

const getCoupons = async (req, res, next) => {
  try {
    const result = await couponService.getCoupons(req.query);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const getCouponById = async (req, res, next) => {
  try {
    const coupon = await couponService.getCouponById(req.params.id);
    res.json({
      success: true,
      data: coupon
    });
  } catch (error) {
    next(error);
  }
};

const updateCoupon = async (req, res, next) => {
  try {
    const coupon = await couponService.updateCoupon(req.params.id, req.body);
    res.json({
      success: true,
      data: coupon
    });
  } catch (error) {
    next(error);
  }
};

const deleteCoupon = async (req, res, next) => {
  try {
    const result = await couponService.deleteCoupon(req.params.id);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const validateCoupon = async (req, res, next) => {
  try {
    const result = await couponService.validateCouponForUser(req.body.code, req.user._id);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const createMyCoupon = async (req, res, next) => {
  try {
    const coupon = await couponService.createSellerCoupon(req.user._id, req.body);
    res.status(201).json({ success: true, data: coupon });
  } catch (error) {
    next(error);
  }
};

const getMyCoupons = async (req, res, next) => {
  try {
    const coupons = await couponService.getSellerCoupons(req.user._id);
    res.json({ success: true, data: coupons });
  } catch (error) {
    next(error);
  }
};

const updateMyCoupon = async (req, res, next) => {
  try {
    const coupon = await couponService.updateSellerCoupon(req.user._id, req.params.id, req.body);
    res.json({ success: true, data: coupon });
  } catch (error) {
    next(error);
  }
};

const deleteMyCoupon = async (req, res, next) => {
  try {
    const result = await couponService.deleteSellerCoupon(req.user._id, req.params.id);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCoupon,
  getCoupons,
  getCouponById,
  updateCoupon,
  deleteCoupon,
  validateCoupon,
  createMyCoupon,
  getMyCoupons,
  updateMyCoupon,
  deleteMyCoupon
};