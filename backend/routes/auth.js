const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { validate } = require('../middleware/validation');
const {
  registerSchema,
  sellerRegisterSchema,
  loginSchema,
  refreshSchema,
  emailOnlySchema,
  otpSchema,
  resetPasswordSchema, changePasswordSchema,
  addAddressSchema,
  updateAddressSchema,
} = require('../utils/validationSchemas');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');

// Storefront customers
router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);

// Seller portal: separate endpoints so a customer account can never sign in
// to the seller dashboard and the role can never be chosen by the client.
router.post('/seller/register', authLimiter, validate(sellerRegisterSchema), authController.sellerRegister);
router.post('/seller/login', authLimiter, validate(loginSchema), authController.sellerLogin);

// Email verification (OTP) — customers and sellers
router.post('/verify-email', authLimiter, validate(otpSchema), authController.verifyEmail);
router.post('/seller/verify-email', authLimiter, validate(otpSchema), authController.sellerVerifyEmail);
router.post('/resend-otp', authLimiter, validate(emailOnlySchema), authController.resendOtp);

// Forgot / reset password: request code -> verify code -> set new password
router.post('/forgot-password', authLimiter, validate(emailOnlySchema), authController.forgotPassword);
router.post('/verify-reset-otp', authLimiter, validate(otpSchema), authController.verifyResetOtp);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), authController.resetPassword);

// Admin portal
router.post('/admin/login', authLimiter, validate(loginSchema), authController.adminLogin);

router.post('/refresh', authLimiter, validate(refreshSchema), authController.refreshToken);

router.get('/profile', authenticate, authController.getProfile);
router.put('/password', authenticate, authLimiter, validate(changePasswordSchema), authController.changePassword);
router.put('/profile', authenticate, authController.updateProfile); // schema chosen per account type in controller

// Saved address book (checkout > addresses). Ownership is enforced in
// authService by scoping every lookup to { _id: req.user._id, 'addresses._id': addressId }.
router.get('/addresses', authenticate, authController.listAddresses);
router.post('/addresses', authenticate, validate(addAddressSchema), authController.addAddress);
router.put('/addresses/:addressId', authenticate, validate(updateAddressSchema), authController.updateAddress);
router.delete('/addresses/:addressId', authenticate, authController.deleteAddress);
router.patch('/addresses/:addressId/default', authenticate, authController.setDefaultAddress);

module.exports = router;
