const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');

// A seller only ever sees reviews left on their own products (enforced in
// reviewService.getForSeller) — moderation itself stays admin-only, see
// routes/reviews.js.
router.get('/', authenticate, authorize('seller'), requireApprovedSeller, reviewController.getForSeller);

module.exports = router;
