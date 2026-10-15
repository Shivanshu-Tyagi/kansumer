const express = require('express');
const router = express.Router();
const controller = require('../controllers/ticketController');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

router.get('/', ...adminOnly, controller.listAll);
router.get('/:id', ...adminOnly, controller.getOne);
router.post('/:id/messages', ...adminOnly, controller.addMessage); // `internal: true` makes it a private note
router.patch('/:id', ...adminOnly, controller.update); // priority, assign: 'me' | null
router.patch('/:id/resolve', ...adminOnly, controller.resolve);

module.exports = router;
