const express = require('express');
const router = express.Router();
const brandLeadController = require('../controllers/brandLeadController');
const { authenticate, authorize } = require('../middleware/auth');

// Admin-only end to end — no seller-side concept of a Lead exists at all.
const adminOnly = [authenticate, authorize('admin', 'superadmin')];

router.get('/', ...adminOnly, brandLeadController.getBrandLeads);
router.get('/:id', ...adminOnly, brandLeadController.getBrandLead);
router.post('/', ...adminOnly, brandLeadController.createBrandLead);
router.put('/:id', ...adminOnly, brandLeadController.updateBrandLead);
router.patch('/:id/status', ...adminOnly, brandLeadController.updateBrandLeadStatus);
router.patch('/:id/link', ...adminOnly, brandLeadController.linkBrandLead);
router.delete('/:id', ...adminOnly, brandLeadController.deleteBrandLead);

module.exports = router;
