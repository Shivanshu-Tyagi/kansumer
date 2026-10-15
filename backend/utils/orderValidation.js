const Joi = require('joi');

const addToCartSchema = Joi.object({
  productId: Joi.string().required(),
  variantId: Joi.string().hex().length(24),
  quantity: Joi.number().integer().required().min(1)
});

const updateCartItemSchema = Joi.object({
  quantity: Joi.number().integer().required().min(1)
});

const createOrderSchema = Joi.object({
  shippingAddress: Joi.object({
    name: Joi.string().required(),
    phone: Joi.string().required(),
    street: Joi.string().required(),
    city: Joi.string().required(),
    state: Joi.string().required(),
    zipCode: Joi.string().pattern(/^[1-9][0-9]{5}$/).messages({ 'string.pattern.base': 'Enter a valid 6-digit pincode' }).required(),
    country: Joi.string()
  }).required(),
  paymentMethod: Joi.string().valid('cod', 'online', 'card').default('cod'),
  couponCode: Joi.string().allow('', null),
  idempotencyKey: Joi.string().max(100).allow('', null)
});

// Status now transitions per seller sub-order (see models/SellerOrder.js) — the
// whole enum minus 'returned', which stays a whole-order-level flag for now.
const updateSellerOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid('pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto', 'cancelled')
    .required()
});

const couponSchema = Joi.object({
  code: Joi.string().required().uppercase(),
  description: Joi.string().allow('', null),
  discountType: Joi.string().valid('percentage', 'fixed').required(),
  // A percentage discount above 100 would make the order total negative
  discountValue: Joi.number().required().min(0).when('discountType', { is: 'percentage', then: Joi.number().max(100) }),
  minOrderAmount: Joi.number().min(0).default(0),
  maxDiscountAmount: Joi.number().min(0),
  startsAt: Joi.date(),
  expiresAt: Joi.date().required(),
  usageLimit: Joi.number().integer().min(1).default(1),
  perUserLimit: Joi.number().integer().min(1).default(1),
  applicableCategories: Joi.array().items(Joi.string())
});

// PUT: every field optional, and only the editable ones — `usedCount`/`seller`
// are never client-settable
const couponUpdateSchema = Joi.object({
  code: Joi.string().uppercase(),
  description: Joi.string().allow('', null),
  discountType: Joi.string().valid('percentage', 'fixed'),
  discountValue: Joi.number().min(0),
  minOrderAmount: Joi.number().min(0),
  maxDiscountAmount: Joi.number().min(0),
  startsAt: Joi.date(),
  expiresAt: Joi.date(),
  usageLimit: Joi.number().integer().min(1),
  perUserLimit: Joi.number().integer().min(1),
  isActive: Joi.boolean(),
  applicableCategories: Joi.array().items(Joi.string())
});

const applyCouponSchema = Joi.object({
  code: Joi.string().required().uppercase()
});

module.exports = {
  addToCartSchema,
  updateCartItemSchema,
  createOrderSchema,
  updateSellerOrderStatusSchema,
  couponSchema,
  couponUpdateSchema,
  applyCouponSchema
};