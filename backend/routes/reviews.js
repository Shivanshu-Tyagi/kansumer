const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin', 'superadmin'));

router.get('/', reviewController.getReviews);
router.patch('/:id/status', reviewController.updateReviewStatus);

module.exports = router;
