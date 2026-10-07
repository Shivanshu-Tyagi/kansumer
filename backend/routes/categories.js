const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', categoryController.getCategories);
router.get('/summary', authenticate, authorize('admin', 'superadmin'), categoryController.getCategorySummary);

module.exports = router;
