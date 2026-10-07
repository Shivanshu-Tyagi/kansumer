const express = require('express');
const Joi = require('joi');
const router = express.Router();
const TaxRule = require('../models/TaxRule');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

router.use(authenticate, authorize('admin', 'superadmin'));

const taxRuleSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required(),
  type: Joi.string().valid('VAT', 'GST', 'Sales Tax').required(),
  rate: Joi.number().min(0).max(100).required(),
  region: Joi.string().trim().min(1).max(100).required(),
  applicableOn: Joi.string().trim().min(1).max(100).required(),
  status: Joi.string().valid('active', 'inactive').default('active'),
});

router.get('/', async (req, res, next) => {
  try {
    const rules = await TaxRule.find().sort({ createdAt: -1 });
    res.json({ success: true, data: rules });
  } catch (error) { next(error); }
});

router.post('/', validate(taxRuleSchema), async (req, res, next) => {
  try {
    const { name, type, rate, region, applicableOn, status } = req.body;
    const rule = await TaxRule.create({ name, type, rate, region, applicableOn, status });
    res.status(201).json({ success: true, data: rule });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const rule = await TaxRule.findByIdAndDelete(req.params.id);
    if (!rule) return res.status(404).json({ success: false, message: 'Tax rule not found' });
    res.json({ success: true });
  } catch (error) { next(error); }
});

module.exports = router;
