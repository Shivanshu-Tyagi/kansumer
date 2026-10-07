const User = require('../models/User');
const SellerProfile = require('../models/SellerProfile');
const { computeOnboardingProgress } = require('../utils/onboardingProgress');
const { serializeProfile } = require('../utils/documentUrls');
const mailService = require('../services/mailService');

const getUsers = async (req, res, next) => {
  try {
    const role = typeof req.query.role === 'string' ? req.query.role : undefined;
    const query = role ? { role } : {};
    let users = await User.find(query).sort({ createdAt: -1 }).lean();

    // Attach onboarding summary for sellers so the admin list can show it
    if (role === 'seller' && users.length) {
      const profiles = await SellerProfile.find({ user: { $in: users.map((u) => u._id) } })
        .select('user onboarding business.type business.displayName tax.gstin slaRecord')
        .lean();
      const byUser = new Map(profiles.map((p) => [String(p.user), p]));
      users = users.map((u) => {
        const p = byUser.get(String(u._id));
        return {
          ...u,
          onboarding: p
            ? p.onboarding
            : { completionPercent: 0, isComplete: false, status: 'draft', completedSteps: [] },
          businessType: p && p.business ? p.business.type : undefined,
          gstin: p && p.tax ? p.tax.gstin : undefined,
          slaRecord: p?.slaRecord || { dispatchViolationCount: 0, flaggedForReview: false },
        };
      });
    }

    res.json({
      success: true,
      data: users
    });
  } catch (error) {
    next(error);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, role } = req.body;

    const SELLER_STATUSES = ['pending', 'approved', 'blocked'];
    const USER_STATUSES = ['active', 'blocked'];

    let update = {};
    if (role === 'seller') {
      if (!SELLER_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `status must be one of ${SELLER_STATUSES.join(', ')}`,
        });
      }
      update.sellerStatus = status;
      // A blocked seller is also locked out of the account entirely
      if (status === 'blocked') update.isActive = false;
      else update.isActive = true;
    } else {
      if (!USER_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `status must be one of ${USER_STATUSES.join(', ')}`,
        });
      }
      update.isActive = status === 'active';
    }

    const before = await User.findById(id).select('sellerStatus isActive role').lean();
    const user = await User.findByIdAndUpdate(id, update, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (user.role === 'seller' && role === 'seller' && before && before.sellerStatus !== status) {
      const event = status === 'approved' ? 'seller_approved' : status === 'blocked' ? 'seller_blocked' : null;
      if (event) {
        mailService.notifyAsync(event, {
          to: user.email,
          toName: user.name,
          data: {
            user: { name: user.name, email: user.email },
            businessName: user.businessName || '',
            reason: typeof req.body.reason === 'string' ? req.body.reason.slice(0, 500) : '',
          },
        });
      }
    }

    // Keep the seller onboarding status in step with admin approval
    if (user && user.role === 'seller' && role === 'seller' && status) {
      const onboardingStatus =
        status === 'approved' ? 'approved' : status === 'blocked' ? 'rejected' : null;
      if (onboardingStatus) {
        await SellerProfile.updateOne(
          { user: id },
          { $set: { 'onboarding.status': onboardingStatus, 'onboarding.reviewedAt': new Date() } },
        );
      }
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // Include the full onboarding profile for sellers
    if (user.role === 'seller') {
      const profile = await SellerProfile.findOne({ user: user._id }).lean();
      user.sellerProfile = profile ? serializeProfile(profile) : null;
      user.onboardingProgress = profile ? computeOnboardingProgress(profile) : null;
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUsers,
  updateUserStatus,
  getUserById
};
