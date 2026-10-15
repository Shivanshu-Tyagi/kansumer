const Joi = require('joi');

const passwordRule = Joi.string().min(8).max(128).required().messages({
  'string.min': 'password must be at least 8 characters',
});

// Storefront registration: the role is always "user" — it can never be chosen
// by the client. Sellers register through /api/auth/seller/register.
const registerSchema = Joi.object({
  name: Joi.string().required().min(2).max(100),
  email: Joi.string().email().required().max(254),
  password: passwordRule,
  phone: Joi.string().allow('', null).max(20),
  role: Joi.string().valid('user').optional(),
});

const sellerRegisterSchema = Joi.object({
  name: Joi.string().required().min(2).max(100),
  email: Joi.string().email().required().max(254),
  password: passwordRule,
  phone: Joi.string().allow('', null).max(20),
  businessName: Joi.string().allow('', null).max(200),
  role: Joi.string().valid('seller').optional(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required().max(254),
  password: Joi.string().required().max(128)
});

const refreshSchema = Joi.object({
  refreshToken: Joi.string().required().max(2048)
});

const updateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(100),
  phone: Joi.string().allow('', null).max(20),
  address: Joi.object({
    street: Joi.string().allow('').max(200),
    city: Joi.string().allow('').max(100),
    state: Joi.string().allow('').max(100),
    zipCode: Joi.alternatives().try(Joi.string().valid(''), Joi.string().pattern(/^[1-9][0-9]{5}$/).messages({ 'string.pattern.base': 'Enter a valid 6-digit pincode' })),
    country: Joi.string().allow('').max(60)
  })
});

const emailOnlySchema = Joi.object({
  email: Joi.string().email().required().max(254),
});

const otpSchema = Joi.object({
  email: Joi.string().email().required().max(254),
  otp: Joi.string().pattern(/^\d{6}$/).required().messages({ 'string.pattern.base': 'otp must be a 6-digit code' }),
});

const resetPasswordSchema = Joi.object({
  resetToken: Joi.string().required().max(2048),
  password: passwordRule,
  confirmPassword: Joi.any().valid(Joi.ref('password')).required().messages({ 'any.only': 'passwords do not match' }),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().max(128),
  newPassword: passwordRule,
});

// Saved address book (GET/POST/PUT/DELETE/PATCH default under /api/auth/addresses)
const addAddressSchema = Joi.object({
  label: Joi.string().allow('', null).max(50),
  street: Joi.string().required().max(200),
  city: Joi.string().required().max(100),
  state: Joi.string().required().max(100),
  zipCode: Joi.string().pattern(/^[1-9][0-9]{5}$/).messages({ 'string.pattern.base': 'Enter a valid 6-digit pincode' }).required(),
  country: Joi.string().allow('', null).max(60),
  isDefault: Joi.boolean(),
});

// isDefault is deliberately not settable here — use PATCH /:addressId/default,
// which also enforces the "exactly one default" invariant.
const updateAddressSchema = Joi.object({
  label: Joi.string().allow('', null).max(50),
  street: Joi.string().max(200),
  city: Joi.string().max(100),
  state: Joi.string().max(100),
  zipCode: Joi.string().pattern(/^[1-9][0-9]{5}$/).messages({ 'string.pattern.base': 'Enter a valid 6-digit pincode' }),
  country: Joi.string().allow('', null).max(60),
}).min(1);

// Admin self-service: changing email or password requires the current password
const adminUpdateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(100),
  email: Joi.string().email().max(254),
  password: Joi.string().min(8).max(128),
  currentPassword: Joi.string().max(128),
})
  .with('password', 'currentPassword')
  .with('email', 'currentPassword');

module.exports = {
  registerSchema,
  sellerRegisterSchema,
  emailOnlySchema,
  otpSchema,
  resetPasswordSchema,
  changePasswordSchema,
  loginSchema,
  refreshSchema,
  updateProfileSchema,
  adminUpdateProfileSchema,
  addAddressSchema,
  updateAddressSchema
};
