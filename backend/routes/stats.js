const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');
const screenStats = require('../services/screenStatsService');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');

router.get('/', authenticate, authorize('admin', 'superadmin'), statsController.getAdminStats);
router.get('/revenue', authenticate, authorize('admin', 'superadmin'), statsController.getRevenueTrend);

// Headline cards for a single screen. Lookup is a fixed whitelist (never a
// dynamic property access on user input), and the seller variant is always
// scoped to the caller's own data.
const respond = (table, scoped) => async (req, res, next) => {
  try {
    const fn = Object.prototype.hasOwnProperty.call(table, req.params.screen) ? table[req.params.screen] : null;
    if (!fn) return res.status(404).json({ success: false, message: 'Unknown stats screen' });
    res.json({ success: true, data: await fn(scoped ? req.user._id : undefined) });
  } catch (error) {
    next(error);
  }
};

router.get('/seller/:screen', authenticate, authorize('seller'), requireApprovedSeller, respond(screenStats.SELLER, true));
router.get('/admin/:screen', authenticate, authorize('admin', 'superadmin'), respond(screenStats.ADMIN, false));

module.exports = router;
