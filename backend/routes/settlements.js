const express = require('express');
const router = express.Router();
const settlementService = require('../services/settlementService');
const { authenticate, authorize } = require('../middleware/auth');

const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Per-seller running balances (sales, commission, pending payable)
router.get('/', ...adminOnly, async (req, res, next) => {
  try {
    const sellers = await settlementService.getAllSellerSummaries();
    res.json({ success: true, data: sellers });
  } catch (error) {
    next(error);
  }
});

// Sweeps every ledger entry past the settlement holdback window into payouts
router.post('/run', ...adminOnly, async (req, res, next) => {
  try {
    const { payouts, skippedSellers } = await settlementService.runSettlementCycle();
    const skippedNote = skippedSellers.length
      ? ` (${skippedSellers.length} seller(s) already settled by a concurrent run)`
      : '';
    res.json({
      success: true,
      data: payouts,
      message: `${payouts.length} payout(s) created${skippedNote}`,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/payouts', ...adminOnly, async (req, res, next) => {
  try {
    const result = await settlementService.getAllPayouts(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

// No live payment aggregator yet — admin confirms the manual bank transfer
router.patch('/payouts/:id/mark-paid', ...adminOnly, async (req, res, next) => {
  try {
    const payout = await settlementService.markPayoutPaid(req.params.id, req.body.referenceId, req.user._id);
    res.json({ success: true, data: payout });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
