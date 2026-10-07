const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin', 'superadmin'));

router.get('/sales', reportController.getSalesReport);
router.get('/products', reportController.getProductReport);

module.exports = router;
