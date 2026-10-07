const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, authorize('admin', 'superadmin'), statsController.getAdminStats);
router.get('/revenue', authenticate, authorize('admin', 'superadmin'), statsController.getRevenueTrend);

module.exports = router;
