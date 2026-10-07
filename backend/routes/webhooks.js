const express = require('express');
const router = express.Router();
const sellerOrderService = require('../services/sellerOrderService');

/**
 * Shiprocket webhook — a courier status update pushed from Shiprocket's
 * infrastructure, not a request from our own frontend, so it deliberately
 * sits outside the `authenticate` (JWT) middleware chain entirely. The only
 * gate is the shared secret configured in Shiprocket's dashboard (Settings >
 * API > Webhooks) and echoed back on every request.
 *
 * Payload field names here (`shipment_id`, `current_status`, `awb`,
 * `courier_name`) follow Shiprocket's documented webhook format, but this
 * has not been verified against a live payload from a real account — if the
 * exact field names differ once real traffic arrives, this is the one place
 * to adjust, not sellerOrderService's mapping/transition logic.
 */
router.post('/shiprocket', async (req, res) => {
  const expected = process.env.SHIPROCKET_WEBHOOK_SECRET;
  const provided = req.headers['x-api-key'] || req.headers['x-webhook-token'];

  // No secret configured at all means webhooks were never set up — refuse
  // rather than silently accepting unauthenticated status changes.
  if (!expected || provided !== expected) {
    return res.status(401).json({ success: false, message: 'Invalid webhook credentials' });
  }

  // Always ack 200 past this point — Shiprocket retries non-2xx responses,
  // and none of "unknown shipment", "unmapped status text", or "stale event"
  // (all handled safely inside applyCourierStatus) are transient failures
  // that a retry would fix.
  try {
    const body = req.body || {};
    const shipmentId = body.shipment_id || body.shipmentId;
    const statusText = body.current_status || body.status || body.shipment_status;
    if (shipmentId && statusText) {
      await sellerOrderService.applyCourierStatus(shipmentId, statusText, {
        awb: body.awb || body.awb_code,
        courierName: body.courier_name,
      });
    }
  } catch (error) {
    console.error('[shiprocket webhook] processing error:', error.message);
  }

  res.status(200).json({ success: true });
});

module.exports = router;
