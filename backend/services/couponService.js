const Coupon = require('../models/Coupon');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

const createCoupon = async (couponData) => {
  const existingCoupon = await Coupon.findOne({ code: couponData.code.toUpperCase() });
  if (existingCoupon) {
    throw new Error('Coupon code already exists');
  }

  const coupon = await Coupon.create({
    ...couponData,
    code: couponData.code.toUpperCase()
  });

  return coupon;
};

const getCoupons = async (query = {}) => {
  const { isActive, page = 1, limit = 20 } = query;
  
  const filter = {};
  if (isActive !== undefined) filter.isActive = isActive === 'true';

  const total = await Coupon.countDocuments(filter);
  const coupons = await Coupon.find(filter)
    .populate('seller', 'name businessName')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  return {
    coupons,
    pagination: {
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      limit: parseInt(limit)
    }
  };
};

const getCouponById = async (id) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw new Error('Coupon not found');
  }
  return coupon;
};

const updateCoupon = async (id, updateData) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw new Error('Coupon not found');
  }

  if (updateData.code && updateData.code !== coupon.code) {
    const existingCoupon = await Coupon.findOne({ code: updateData.code.toUpperCase() });
    if (existingCoupon) {
      throw new Error('Coupon code already exists');
    }
    updateData.code = updateData.code.toUpperCase();
  }

  Object.assign(coupon, updateData);
  await coupon.save();
  return coupon;
};

const deleteCoupon = async (id) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw new Error('Coupon not found');
  }

  await coupon.deleteOne();
  return { message: 'Coupon deleted successfully' };
};

const validateCouponForUser = async (code, userId) => {
  const coupon = await Coupon.findOne({ code: code.toUpperCase() });
  
  if (!coupon) {
    return { valid: false, message: 'Invalid coupon code' };
  }

  if (!coupon.isActive) {
    return { valid: false, message: 'Coupon is not active' };
  }

  const now = new Date();
  if (now < coupon.startsAt) {
    return { valid: false, message: 'Coupon is not yet active' };
  }

  if (now > coupon.expiresAt) {
    return { valid: false, message: 'Coupon has expired' };
  }

  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, message: 'Coupon usage limit reached' };
  }

  return {
    valid: true,
    coupon: {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderAmount: coupon.minOrderAmount,
      maxDiscountAmount: coupon.maxDiscountAmount
    }
  };
};

/* ------------------------- seller-owned coupons ------------------------- */
// A seller's own promotion — the discount comes out of their own payable at
// checkout (see orderService.createOrder), never the platform's, so `seller`
// is always stamped from the authenticated session, never client-supplied.

const createSellerCoupon = async (sellerId, couponData) => {
  const existingCoupon = await Coupon.findOne({ code: couponData.code.toUpperCase() });
  if (existingCoupon) {
    throw new Error('Coupon code already exists');
  }

  return Coupon.create({
    ...couponData,
    code: couponData.code.toUpperCase(),
    seller: sellerId,
  });
};

const getSellerCoupons = async (sellerId) => Coupon.find({ seller: sellerId }).sort({ createdAt: -1 });

const updateSellerCoupon = async (sellerId, id, updateData) => {
  const coupon = await Coupon.findOne({ _id: id, seller: sellerId });
  if (!coupon) throw httpError('Coupon not found', 404);

  delete updateData.seller;
  if (updateData.code && updateData.code !== coupon.code) {
    const existingCoupon = await Coupon.findOne({ code: updateData.code.toUpperCase() });
    if (existingCoupon) throw new Error('Coupon code already exists');
    updateData.code = updateData.code.toUpperCase();
  }

  Object.assign(coupon, updateData);
  await coupon.save();
  return coupon;
};

const deleteSellerCoupon = async (sellerId, id) => {
  const coupon = await Coupon.findOne({ _id: id, seller: sellerId });
  if (!coupon) throw httpError('Coupon not found', 404);

  await coupon.deleteOne();
  return { message: 'Coupon deleted successfully' };
};

module.exports = {
  createCoupon,
  getCoupons,
  getCouponById,
  updateCoupon,
  deleteCoupon,
  validateCouponForUser,
  createSellerCoupon,
  getSellerCoupons,
  updateSellerCoupon,
  deleteSellerCoupon
};