const User = require('../models/User');
const Admin = require('../models/Admin');
const { generateTokens, verifyRefreshToken } = require('../middleware/auth');
const mailService = require('./mailService');
const otpService = require('./otpService');

const httpError = (message, status, code, details) => {
  const err = new Error(message);
  err.statusCode = status;
  if (code) err.code = code;
  if (details) err.details = details;
  return err;
};

const sendWelcome = (user) =>
  mailService.notifyAsync(user.role === 'seller' ? 'seller_welcome' : 'customer_welcome', {
    to: user.email,
    toName: user.name,
    data: { user: { name: user.name, email: user.email } },
  });

const issueTokens = (user) => {
  const tokens = generateTokens(user, 'user');
  return { user: publicUser(user), token: tokens.accessToken, refreshToken: tokens.refreshToken };
};

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  emailVerified: user.emailVerified !== false,
  sellerStatus: user.role === 'seller' ? user.sellerStatus : undefined,
  businessName: user.role === 'seller' ? user.businessName : undefined,
});

/**
 * Create an account. `role` is decided by the calling endpoint, never by the
 * request body.
 */
const registerUser = async (userData, role = 'user') => {
  const { email, name, password, phone, businessName } = userData;
  const normalizedEmail = String(email).toLowerCase().trim();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw httpError('User already exists with this email', 409);
  }

  // Email verification is enforced whenever the mail integration can deliver
  // codes. Without a working mail setup accounts are activated immediately so
  // the platform keeps working (a warning is logged).
  const verificationRequired = await otpService.isMailReady();

  const user = await User.create({
    name,
    email: normalizedEmail,
    password,
    phone,
    role: role === 'seller' ? 'seller' : 'user',
    businessName: role === 'seller' ? businessName : undefined,
    sellerStatus: 'pending',
    emailVerified: !verificationRequired,
    emailVerifiedAt: verificationRequired ? undefined : new Date(),
  });

  if (!verificationRequired) {
    console.warn('[auth] Mail integration not configured - account activated without email verification:', normalizedEmail);
    sendWelcome(user);
    return { ...issueTokens(user), requiresVerification: false };
  }

  let otp;
  try {
    otp = await otpService.issue(normalizedEmail, 'verify_email', { name: user.name });
  } catch (error) {
    // The account exists; the user can request a new code from the verify screen
    console.error('[auth] could not send verification code:', error.message);
  }

  return {
    requiresVerification: true,
    email: normalizedEmail,
    user: publicUser(user),
    otp: otp ? { expiresAt: otp.expiresAt, resendAvailableAt: otp.resendAvailableAt } : null,
  };
};

/** Confirms the registration code and signs the user in. */
const verifyEmail = async (email, code, portal = 'storefront') => {
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw httpError('No active code found. Please request a new one.', 400);
  }
  if (portal === 'seller' && user.role !== 'seller') {
    throw httpError('This account is not registered as a seller', 403);
  }

  // The code is ALWAYS checked — this endpoint issues tokens, so it must never
  // succeed without a valid, unconsumed code.
  try {
    await otpService.verify(normalizedEmail, 'verify_email', code, { consume: true });
  } catch (error) {
    if (user.emailVerified && error.statusCode === 400 && /No active code/.test(error.message)) {
      throw httpError('This email is already verified. Please sign in.', 400, 'ALREADY_VERIFIED');
    }
    throw error;
  }

  if (!user.emailVerified) {
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    await user.save();
    sendWelcome(user);
  }

  if (!user.isActive) {
    throw httpError('Account is deactivated', 403);
  }
  return issueTokens(user);
};

/** Re-sends the registration code. Always resolves so emails cannot be enumerated. */
const resendVerification = async (email) => {
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user || user.emailVerified) {
    return { sent: false };
  }
  const otp = await otpService.issue(normalizedEmail, 'verify_email', { name: user.name });
  return { sent: true, expiresAt: otp.expiresAt, resendAvailableAt: otp.resendAvailableAt };
};

/* ------------------------------ password reset ------------------------------ */

const forgotPassword = async (email) => {
  const normalizedEmail = String(email).toLowerCase().trim();
  if (!(await otpService.isMailReady())) {
    throw httpError('Password reset by email is not available right now. Please contact support.', 503);
  }
  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !user.isActive) {
    // Same response as success so account existence is not revealed
    return { sent: false };
  }
  const otp = await otpService.issue(normalizedEmail, 'reset_password', { name: user.name });
  return { sent: true, expiresAt: otp.expiresAt, resendAvailableAt: otp.resendAvailableAt };
};

const verifyResetOtp = async (email, code) => {
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw httpError('No active code found. Please request a new one.', 400);
  }
  const otpDoc = await otpService.verify(normalizedEmail, 'reset_password', code, { consume: false });
  return { resetToken: otpService.signResetToken(otpDoc, user), email: normalizedEmail };
};

const resetPassword = async (resetToken, password) => {
  const decoded = otpService.verifyResetToken(resetToken);
  const otpDoc = await otpService.getById(decoded.otp);
  if (!otpDoc || !otpDoc.verifiedAt || otpDoc.consumedAt || otpDoc.expiresAt < new Date()) {
    throw httpError('This password reset link has expired. Please start again.', 401);
  }

  const user = await User.findById(decoded.uid).select('+password');
  if (!user || user.email !== otpDoc.email) {
    throw httpError('This password reset link has expired. Please start again.', 401);
  }
  const currentFp = require('crypto').createHash('sha256').update(user.password || '').digest('hex').slice(0, 16);
  if (currentFp !== decoded.fp) {
    throw httpError('This password reset link has expired. Please start again.', 401);
  }

  user.password = password; // hashed by the pre-save hook
  user.passwordChangedAt = new Date();
  if (!user.emailVerified) {
    // Proving control of the inbox also verifies the address
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
  }
  await user.save();
  await otpService.consume(otpDoc._id);

  mailService.notifyAsync('password_changed', {
    to: user.email,
    toName: user.name,
    data: { user: { name: user.name, email: user.email }, changedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) },
  });

  return { email: user.email, role: user.role };
};

/**
 * In-session password change (customer or seller). Requires the current
 * password; ends every other session (see passwordChangedAt check in
 * middleware/auth.js) and hands back fresh tokens for this one.
 */
const changePassword = async (userId, currentPassword, newPassword) => {
  const user = await User.findById(userId).select('+password');
  if (!user) throw httpError('User not found', 404);
  if (!(await user.comparePassword(currentPassword))) {
    throw httpError('Current password is incorrect', 400);
  }
  if (await user.comparePassword(newPassword)) {
    throw httpError('New password must be different from your current password', 400);
  }

  user.password = newPassword; // hashed by the pre-save hook
  // Truncated to the second so the fresh tokens issued below (same second) stay valid
  user.passwordChangedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  await user.save();

  mailService.notifyAsync('password_changed', {
    to: user.email,
    toName: user.name,
    data: { user: { name: user.name, email: user.email }, changedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) },
  });

  const tokens = generateTokens(user, 'user');
  return { token: tokens.accessToken, refreshToken: tokens.refreshToken };
};

/**
 * @param {('storefront'|'seller')} portal  The seller portal only accepts
 *   accounts whose role is "seller"; the storefront accepts any customer account.
 */
const loginUser = async (email, password, portal = 'storefront') => {
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    throw httpError('Invalid credentials', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw httpError('Invalid credentials', 401);
  }

  if (!user.isActive) {
    throw httpError('Account is deactivated', 403);
  }

  if (portal === 'seller' && user.role !== 'seller') {
    throw httpError('This account is not registered as a seller', 403);
  }

  if (!user.emailVerified) {
    if (await otpService.isMailReady()) {
      let otp = null;
      try {
        otp = await otpService.issue(user.email, 'verify_email', { name: user.name });
      } catch (_) {
        /* cooldown / quota - the verify screen offers resend */
      }
      throw httpError(
        'Please verify your email address. We have sent a 6-digit code to your inbox.',
        403,
        'EMAIL_NOT_VERIFIED',
        { email: user.email, otp: otp ? { expiresAt: otp.expiresAt, resendAvailableAt: otp.resendAvailableAt } : null },
      );
    }
    // Mail not configured: do not lock the user out
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    await user.save();
  }

  if (portal === 'seller' && user.sellerStatus === 'blocked') {
    throw httpError('Your seller account has been blocked. Please contact support.', 403);
  }

  const tokens = generateTokens(user, 'user');

  return {
    user: publicUser(user),
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken
  };
};

const loginAdmin = async (email, password) => {
  const normalizedEmail = String(email).toLowerCase().trim();
  const admin = await Admin.findOne({ email: normalizedEmail }).select('+password');

  if (!admin) {
    throw httpError('Invalid credentials', 401);
  }

  const isMatch = await admin.comparePassword(password);
  if (!isMatch) {
    throw httpError('Invalid credentials', 401);
  }

  if (!admin.isActive) {
    throw httpError('Account is deactivated', 403);
  }

  const tokens = generateTokens(admin, 'admin');

  return {
    user: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role
    },
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken
  };
};

const refreshToken = async (token) => {
  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch (error) {
    throw httpError('Invalid refresh token', 401);
  }

  const isAdmin = decoded.type === 'admin' || decoded.type === 'superadmin';
  const account = isAdmin ? await Admin.findById(decoded.id) : await User.findById(decoded.id);

  if (!account || !account.isActive) {
    throw httpError('User not found or inactive', 401);
  }
  if (account.passwordChangedAt && decoded.iat < Math.floor(account.passwordChangedAt.getTime() / 1000)) {
    throw httpError('Session expired — please sign in again', 401);
  }

  // Roles are re-derived from the current database record
  const tokens = generateTokens(account, isAdmin ? 'admin' : 'user');

  return {
    user: {
      id: account._id,
      name: account.name,
      email: account.email,
      role: account.role
    },
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken
  };
};

const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw httpError('User not found', 404);
  }
  return user;
};

const updateUserProfile = async (userId, updateData) => {
  const user = await User.findById(userId);
  if (!user) {
    throw httpError('User not found', 404);
  }

  const allowedFields = ['name', 'phone', 'address'];
  allowedFields.forEach(field => {
    if (updateData[field] !== undefined) {
      if (field === 'address') {
        const current = user.address && typeof user.address.toObject === 'function'
          ? user.address.toObject()
          : (user.address || {});
        user.address = { ...current, ...updateData.address };
      } else {
        user[field] = updateData[field];
      }
    }
  });

  await user.save();
  return user;
};

const updateAdminProfile = async (adminId, updateData) => {
  const admin = await Admin.findById(adminId).select('+password');
  if (!admin) {
    throw httpError('Admin not found', 404);
  }

  const wantsEmail = updateData.email !== undefined && updateData.email.toLowerCase().trim() !== admin.email;
  const wantsPassword = updateData.password !== undefined;

  if (wantsEmail || wantsPassword) {
    if (!updateData.currentPassword || !(await admin.comparePassword(updateData.currentPassword))) {
      throw httpError('Current password is incorrect', 401);
    }
  }

  if (updateData.name !== undefined) admin.name = updateData.name;
  if (wantsEmail) {
    const email = updateData.email.toLowerCase().trim();
    const taken = await Admin.findOne({ email, _id: { $ne: admin._id } });
    if (taken) throw httpError('Email already exists', 409);
    admin.email = email;
  }
  if (wantsPassword) admin.password = updateData.password; // hashed by the pre-save hook

  await admin.save();
  return {
    id: admin._id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
  };
};

/**
 * Saved address book (checkout > addresses). Addresses live as an embedded
 * array on User, so every write that touches `isDefault` below is a single
 * atomic update on that one document (arrayFilters, not read-then-write) —
 * MongoDB serializes concurrent writes to the same document, so whichever
 * of two racing "set default" calls lands last leaves exactly one address
 * with isDefault: true, never zero and never two.
 */
const listAddresses = async (userId) => {
  const user = await User.findById(userId).select('addresses');
  if (!user) throw httpError('User not found', 404);
  return user.addresses;
};

const addAddress = async (userId, addressData) => {
  const user = await User.findById(userId).select('addresses');
  if (!user) throw httpError('User not found', 404);

  const isFirst = user.addresses.length === 0;
  const address = {};
  ['label', 'street', 'city', 'state', 'zipCode', 'country'].forEach((field) => {
    if (addressData[field] !== undefined) address[field] = addressData[field];
  });
  // The user's very first address is always the default, regardless of
  // what was passed in.
  address.isDefault = isFirst ? true : !!addressData.isDefault;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $push: { addresses: address } },
    { new: true, runValidators: true },
  ).select('addresses');

  const created = updated.addresses[updated.addresses.length - 1];

  if (address.isDefault) {
    // Demote any other address still marked default in the same atomic
    // fashion as setDefaultAddress below — covers both the isFirst case
    // racing another concurrent first-add, and an explicit isDefault:true
    // passed for a later address.
    await User.updateOne(
      { _id: userId },
      { $set: { 'addresses.$[other].isDefault': false } },
      { arrayFilters: [{ 'other._id': { $ne: created._id }, 'other.isDefault': true }] },
    );
  }

  return created;
};

const updateAddress = async (userId, addressId, updateData) => {
  const setOps = {};
  ['label', 'street', 'city', 'state', 'zipCode', 'country'].forEach((field) => {
    if (updateData[field] !== undefined) setOps[`addresses.$.${field}`] = updateData[field];
  });

  // Scoping the filter to { _id: userId, 'addresses._id': addressId } is
  // both the ownership check and the lookup: an addressId that exists but
  // belongs to a different user matches nothing here, same as one that
  // doesn't exist at all — either way this 404s rather than leaking whose
  // address it actually is.
  const updated = await User.findOneAndUpdate(
    { _id: userId, 'addresses._id': addressId },
    { $set: setOps },
    { new: true, runValidators: true },
  ).select('addresses');

  if (!updated) throw httpError('Address not found', 404);
  return updated.addresses.id(addressId);
};

const deleteAddress = async (userId, addressId) => {
  const user = await User.findOne({ _id: userId, 'addresses._id': addressId }).select('addresses');
  if (!user) throw httpError('Address not found', 404);

  const wasDefault = user.addresses.id(addressId).isDefault;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $pull: { addresses: { _id: addressId } } },
    { new: true },
  ).select('addresses');

  if (wasDefault && updated.addresses.length > 0) {
    // Never leave a user with addresses but no default — promote the most
    // recently added remaining one (last in insertion order).
    const promoted = updated.addresses[updated.addresses.length - 1];
    await User.updateOne(
      { _id: userId, 'addresses._id': promoted._id },
      { $set: { 'addresses.$.isDefault': true } },
    );
    promoted.isDefault = true;
  }

  return updated.addresses;
};

const setDefaultAddress = async (userId, addressId) => {
  // One atomic update sets the target true and every other address false
  // in the same document write — there is no read-then-write window for a
  // concurrent call to land in between.
  const updated = await User.findOneAndUpdate(
    { _id: userId, 'addresses._id': addressId },
    {
      $set: {
        'addresses.$[target].isDefault': true,
        'addresses.$[other].isDefault': false,
      },
    },
    {
      new: true,
      arrayFilters: [{ 'target._id': addressId }, { 'other._id': { $ne: addressId } }],
    },
  ).select('addresses');

  if (!updated) throw httpError('Address not found', 404);
  return updated.addresses;
};

module.exports = {
  registerUser,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  updateAdminProfile,
  loginUser,
  loginAdmin,
  refreshToken,
  getUserProfile,
  updateUserProfile,
  listAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress
};
