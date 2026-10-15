const express = require('express');
const router = express.Router();
const controller = require('../controllers/ticketController');
const { authenticate, authorize } = require('../middleware/auth');

// Any seller account can reach the platform — including one still being reviewed or one that was blocked,
// who may need support most. Everything is scoped to the caller's own tickets in ticketService.
const sellerOnly = [authenticate, authorize('seller')];

router.post('/', ...sellerOnly, controller.create);
router.get('/', ...sellerOnly, controller.listMine);
router.get('/:id', ...sellerOnly, controller.getOne);
router.post('/:id/messages', ...sellerOnly, controller.addMessage);
router.patch('/:id/close', ...sellerOnly, controller.close);
router.post('/:id/reopen', ...sellerOnly, controller.reopen);

module.exports = router;
