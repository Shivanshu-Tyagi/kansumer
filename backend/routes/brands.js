const express = require('express');
const router = express.Router();
const brandController = require('../controllers/brandController');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Public directory / storefront lookup — optionalAuth so an admin viewing
// while logged in sees unverified/inactive brands too (see controller).
router.get('/', optionalAuth, brandController.getBrands);
router.get('/spotlight', brandController.getSpotlightBrand);
router.get('/:idOrSlug', optionalAuth, brandController.getBrand);

router.put('/:id', ...adminOnly, brandController.updateBrand);
router.patch('/:id/review', ...adminOnly, brandController.reviewBrand);
router.patch('/:id/curate', ...adminOnly, brandController.setCuration);
router.patch('/:id/spotlight', ...adminOnly, brandController.setSpotlight);

module.exports = router;
