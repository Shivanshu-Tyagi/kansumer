const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const User = require('../models/User');

/**
 * Map a database account to the role string used by `authorize()`.
 * Roles are always derived from the database record (never from the token
 * payload) so that demotions / blocks take effect immediately.
 */
const resolveUserType = (account, source) => {
  if (source === 'admin') {
    return account.role === 'superadmin' ? 'superadmin' : 'admin';
  }
  // Only the User.role value "seller" grants seller access; anything else
  // (including a stray "admin" value in the users collection) is a customer.
  return account.role === 'seller' ? 'seller' : 'user';
};

const extractBearer = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
};

const loadAccount = async (decoded) => {
  if (!decoded || !decoded.id) return null;
  if (decoded.type === 'admin' || decoded.type === 'superadmin') {
    const admin = await Admin.findById(decoded.id);
    return admin ? { account: admin, source: 'admin' } : null;
  }
  const user = await User.findById(decoded.id);
  return user ? { account: user, source: 'user' } : null;
};

const authenticate = async (req, res, next) => {
  try {
    const token = extractBearer(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token'
      });
    }

    // Refresh tokens must never be accepted as access tokens
    if (decoded.kind && decoded.kind !== 'access') {
      return res.status(401).json({ success: false, message: 'Invalid token' });
    }

    const loaded = await loadAccount(decoded);
    if (!loaded) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    if (loaded.account.isActive === false) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated'
      });
    }

    // A password change/reset ends every session issued before it
    if (loaded.account.passwordChangedAt && decoded.iat < Math.floor(loaded.account.passwordChangedAt.getTime() / 1000)) {
      return res.status(401).json({ success: false, message: 'Session expired — please sign in again' });
    }

    req.user = loaded.account;
    req.userType = resolveUserType(loaded.account, loaded.source);
    req.accountSource = loaded.source;
    next();
  } catch (error) {
    next(error);
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.userType || !roles.includes(req.userType)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to perform this action'
      });
    }
    next();
  };
};

/**
 * Sellers must be approved by an admin before they can manage products,
 * orders or shipments. Admins always pass.
 */
const requireApprovedSeller = (req, res, next) => {
  if (req.userType === 'seller') {
    if (req.user.sellerStatus === 'blocked') {
      return res.status(403).json({
        success: false,
        message: 'Your seller account has been blocked. Please contact support.'
      });
    }
    if (req.user.sellerStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Your seller account is pending approval. Complete onboarding and wait for admin review.'
      });
    }
  }
  next();
};

const generateTokens = (account, source = 'user') => {
  const type = resolveUserType(account, source === 'admin' ? 'admin' : 'user');

  const accessToken = jwt.sign(
    { id: account._id, type, kind: 'access' },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '15m' }
  );

  const refreshToken = jwt.sign(
    { id: account._id, type, kind: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d' }
  );

  return { accessToken, refreshToken };
};

const optionalAuth = async (req, res, next) => {
  try {
    const token = extractBearer(req);
    if (!token) {
      return next();
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.kind && decoded.kind !== 'access') return next();
      const loaded = await loadAccount(decoded);
      if (loaded && loaded.account.isActive !== false) {
        req.user = loaded.account;
        req.userType = resolveUserType(loaded.account, loaded.source);
        req.accountSource = loaded.source;
      }
    } catch (error) {
      // Invalid token, proceed as unauthenticated
    }
    next();
  } catch (error) {
    next(error);
  }
};

const verifyRefreshToken = (token) => {
  const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  if (decoded.kind && decoded.kind !== 'refresh') {
    throw new Error('Invalid refresh token');
  }
  return decoded;
};

module.exports = {
  authenticate,
  authorize,
  requireApprovedSeller,
  generateTokens,
  verifyRefreshToken,
  optionalAuth,
  resolveUserType,
  loadAccount
};
