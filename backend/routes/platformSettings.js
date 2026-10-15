const express = require('express');
const router = express.Router();
const platformSettingsService = require('../services/platformSettingsService');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Marketplace-wide business rules (settlement cycle, response windows, dispatch SLA,
// return window, low-stock threshold...) — never hardcoded, always here.
router.get('/', ...adminOnly, async (req, res, next) => {
  try {
    const settings = await platformSettingsService.getSettings();
    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
});

// The only setting the public storefront needs: where customers can reach
// the operator. Deliberately NOT the whole settings document (
// SLA thresholds ... are internal business rules).
router.get('/public', async (req, res, next) => {
  try {
    const settings = await platformSettingsService.getSettings();
    res.json({ success: true, data: { supportEmail: settings.supportEmail || '' } });
  } catch (error) {
    next(error);
  }
});

router.put('/', ...adminOnly, async (req, res, next) => {
  try {
    const {
      settlementCycleDays,
      complaintSlaHours,
      ticketFirstResponseHours,
      returnResponseHours,
      refundResponseHours,
      slaViolationsBeforeAdminAlert,
      slaViolationsBeforeFlag,
      supportEmail,
    } = req.body;
    if (settlementCycleDays !== undefined && (typeof settlementCycleDays !== 'number' || settlementCycleDays < 0 || settlementCycleDays > 90)) {
      return res.status(400).json({ success: false, message: 'settlementCycleDays must be a number between 0 and 90' });
    }
    if (ticketFirstResponseHours !== undefined && (typeof ticketFirstResponseHours !== 'number' || ticketFirstResponseHours < 1 || ticketFirstResponseHours > 336)) {
      return res.status(400).json({ success: false, message: 'ticketFirstResponseHours must be a number between 1 and 336' });
    }
    if (complaintSlaHours !== undefined && (typeof complaintSlaHours !== 'number' || complaintSlaHours < 1 || complaintSlaHours > 336)) {
      return res.status(400).json({ success: false, message: 'complaintSlaHours must be a number between 1 and 336' });
    }
    if (returnResponseHours !== undefined && (typeof returnResponseHours !== 'number' || returnResponseHours < 1 || returnResponseHours > 336)) {
      return res.status(400).json({ success: false, message: 'returnResponseHours must be a number between 1 and 336' });
    }
    if (refundResponseHours !== undefined && (typeof refundResponseHours !== 'number' || refundResponseHours < 1 || refundResponseHours > 336)) {
      return res.status(400).json({ success: false, message: 'refundResponseHours must be a number between 1 and 336' });
    }
    if (slaViolationsBeforeAdminAlert !== undefined && (typeof slaViolationsBeforeAdminAlert !== 'number' || slaViolationsBeforeAdminAlert < 1 || slaViolationsBeforeAdminAlert > 100)) {
      return res.status(400).json({ success: false, message: 'slaViolationsBeforeAdminAlert must be a number between 1 and 100' });
    }
    if (slaViolationsBeforeFlag !== undefined && (typeof slaViolationsBeforeFlag !== 'number' || slaViolationsBeforeFlag < 1 || slaViolationsBeforeFlag > 100)) {
      return res.status(400).json({ success: false, message: 'slaViolationsBeforeFlag must be a number between 1 and 100' });
    }
    if (supportEmail !== undefined && (typeof supportEmail !== 'string' || (supportEmail !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim())))) {
      return res.status(400).json({ success: false, message: 'supportEmail must be a valid email address (or empty to clear it)' });
    }
    const settings = await platformSettingsService.updateSettings(
      {
        settlementCycleDays,
        complaintSlaHours,
        ticketFirstResponseHours,
        returnResponseHours,
        refundResponseHours,
        slaViolationsBeforeAdminAlert,
        slaViolationsBeforeFlag,
        supportEmail: supportEmail === undefined ? undefined : supportEmail.trim(),
      },
      req.user._id,
    );
    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
