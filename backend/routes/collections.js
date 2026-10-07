const express = require('express');
const router = express.Router();
const collectionController = require('../controllers/collectionController');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Public homepage feed (optionalAuth so an admin viewing while logged in
// gets the unresolved all-status list instead — see controller).
router.get('/', optionalAuth, collectionController.getCollections);
router.patch('/reorder', ...adminOnly, collectionController.reorderCollections);
router.get('/:idOrSlug', optionalAuth, collectionController.getCollection);
router.post('/', ...adminOnly, collectionController.createCollection);
router.put('/:id', ...adminOnly, collectionController.updateCollection);
router.delete('/:id', ...adminOnly, collectionController.deleteCollection);

module.exports = router;
