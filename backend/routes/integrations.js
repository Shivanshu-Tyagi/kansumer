const express = require('express');
const Joi = require('joi');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const mailService = require('../services/mailService');
const { byKey } = require('../templates/email');

// Every integration endpoint is admin-only
router.use(authenticate, authorize('admin', 'superadmin'));

const optionalText = (max) => Joi.string().trim().allow('').max(max);
const optionalUrl = Joi.string().trim().allow('').max(300).uri({ scheme: ['http', 'https'] });

const mailSettingsSchema = Joi.object({
  enabled: Joi.boolean(),
  apiKey: Joi.string().trim().allow('').max(1000),
  clearApiKey: Joi.boolean(),
  host: optionalText(100),
  fromAddress: Joi.string().trim().allow('').email({ tlds: { allow: false } }).max(254),
  fromName: optionalText(100),
  adminEmail: Joi.string().trim().allow('').email({ tlds: { allow: false } }).max(254),
  supportEmail: Joi.string().trim().allow('').email({ tlds: { allow: false } }).max(254),
  storefrontUrl: optionalUrl,
  sellerPortalUrl: optionalUrl,
  adminUrl: optionalUrl,
  notifications: Joi.object().pattern(Joi.string().max(60), Joi.boolean()),
});

const testSchema = Joi.object({
  to: Joi.string().trim().email({ tlds: { allow: false } }).max(254).required(),
});

/* -------------------------------- mail -------------------------------- */

// GET /api/integrations/mail
router.get('/mail', async (req, res, next) => {
  try {
    res.json({ success: true, data: await mailService.getPublicSettings() });
  } catch (error) {
    next(error);
  }
});

// PUT /api/integrations/mail
router.put('/mail', validate(mailSettingsSchema), async (req, res, next) => {
  try {
    const data = await mailService.saveSettings(req.body, req.user._id);
    res.json({ success: true, message: 'Mail settings saved', data });
  } catch (error) {
    next(error);
  }
});

// POST /api/integrations/mail/test  { to }
router.post('/mail/test', validate(testSchema), async (req, res, next) => {
  try {
    const settings = await mailService.getSettings();
    if (!settings.apiKey || !settings.fromAddress) {
      return res.status(400).json({
        success: false,
        message: 'Save an API key and a sender address before sending a test email',
      });
    }
    const result = await mailService.sendTestEmail(req.body.to, req.user._id);
    res.status(result.ok ? 200 : 502).json({
      success: result.ok,
      message: result.ok ? `Test email sent to ${req.body.to}` : `ZeptoMail rejected the request: ${result.message}`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/integrations/mail/templates/:key/preview  -> rendered HTML with sample data
router.get('/mail/templates/:key/preview', async (req, res, next) => {
  try {
    const tpl = byKey[req.params.key];
    if (!tpl) return res.status(404).json({ success: false, message: 'Template not found' });
    const { subject, html } = await mailService.renderTemplate(tpl.key, tpl.sample || {});
    res.json({ success: true, data: { key: tpl.key, subject, html } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
