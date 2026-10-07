const authService = require('../services/authService');
const { updateProfileSchema, adminUpdateProfileSchema } = require('../utils/validationSchemas');

const register = async (req, res, next) => {
  try {
    const result = await authService.registerUser(req.body, 'user');
    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const sellerRegister = async (req, res, next) => {
  try {
    const result = await authService.registerUser(req.body, 'seller');
    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body.email, req.body.password, 'storefront');
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const sellerLogin = async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body.email, req.body.password, 'seller');
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const adminLogin = async (req, res, next) => {
  try {
    const result = await authService.loginAdmin(req.body.email, req.body.password);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const result = await authService.verifyEmail(req.body.email, req.body.otp, 'storefront');
    res.json({ success: true, message: 'Email verified', data: result });
  } catch (error) {
    next(error);
  }
};

const sellerVerifyEmail = async (req, res, next) => {
  try {
    const result = await authService.verifyEmail(req.body.email, req.body.otp, 'seller');
    res.json({ success: true, message: 'Email verified', data: result });
  } catch (error) {
    next(error);
  }
};

const resendOtp = async (req, res, next) => {
  try {
    const result = await authService.resendVerification(req.body.email);
    res.json({
      success: true,
      message: 'If this email needs verification, a new code has been sent.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const result = await authService.forgotPassword(req.body.email);
    res.json({
      success: true,
      message: 'If an account exists for this email, a 6-digit code has been sent.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const verifyResetOtp = async (req, res, next) => {
  try {
    const result = await authService.verifyResetOtp(req.body.email, req.body.otp);
    res.json({ success: true, message: 'Code verified. You can now set a new password.', data: result });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    if (req.accountSource === 'admin') {
      return res.status(403).json({ success: false, message: 'Not available for admin accounts' });
    }
    const data = await authService.changePassword(req.user._id, req.body.currentPassword, req.body.newPassword);
    res.json({ success: true, message: 'Password updated. Other devices have been signed out.', data });
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const result = await authService.resetPassword(req.body.resetToken, req.body.password);
    res.json({ success: true, message: 'Password updated. Please sign in with your new password.', data: result });
  } catch (error) {
    next(error);
  }
};

const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const result = await authService.refreshToken(refreshToken);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const getProfile = async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: req.user
    });
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const { error } = (req.accountSource === 'admin' ? adminUpdateProfileSchema : updateProfileSchema)
      .validate(req.body, { abortEarly: false });
    if (error) {
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/"/g, '') })),
      });
    }

    const data = req.accountSource === 'admin'
      ? await authService.updateAdminProfile(req.user._id, req.body)
      : await authService.updateUserProfile(req.user._id, req.body);
    res.json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

const listAddresses = async (req, res, next) => {
  try {
    const addresses = await authService.listAddresses(req.user._id);
    res.json({
      success: true,
      data: addresses
    });
  } catch (error) {
    next(error);
  }
};

const addAddress = async (req, res, next) => {
  try {
    const address = await authService.addAddress(req.user._id, req.body);
    res.status(201).json({
      success: true,
      data: address
    });
  } catch (error) {
    next(error);
  }
};

const updateAddress = async (req, res, next) => {
  try {
    const address = await authService.updateAddress(req.user._id, req.params.addressId, req.body);
    res.json({
      success: true,
      data: address
    });
  } catch (error) {
    next(error);
  }
};

const deleteAddress = async (req, res, next) => {
  try {
    const addresses = await authService.deleteAddress(req.user._id, req.params.addressId);
    res.json({
      success: true,
      data: addresses
    });
  } catch (error) {
    next(error);
  }
};

const setDefaultAddress = async (req, res, next) => {
  try {
    const addresses = await authService.setDefaultAddress(req.user._id, req.params.addressId);
    res.json({
      success: true,
      data: addresses
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  sellerRegister,
  verifyEmail,
  sellerVerifyEmail,
  resendOtp,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  login,
  sellerLogin,
  adminLogin,
  refreshToken,
  getProfile,
  updateProfile,
  listAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress
};
