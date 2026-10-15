const express = require('express');
const router = express.Router();
const pincodeService = require('../services/pincodeService');

// Public: used by address forms before sign-in too (checkout, onboarding)
router.get('/:pin', async (req, res, next) => {
  try {
    const result = await pincodeService.lookup(req.params.pin);
    const status = result.valid === false ? (pincodeService.FORMAT.test(req.params.pin) ? 404 : 400) : 200;
    res.status(status).json({ success: result.valid !== false, data: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
