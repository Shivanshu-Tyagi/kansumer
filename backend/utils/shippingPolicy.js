// The one place that decides what delivery costs. Platform rule: orders over
// PLATFORM_FREE_ABOVE ship free, otherwise a flat fee. On top of that a seller can
// offer free delivery from their own minimum (agreement.sla.freeDelivery); because a
// cart is charged one shipping fee, it only becomes free that way when EVERY seller in
// it offers free delivery and their own items reach their own minimum.
const PLATFORM_FREE_ABOVE = 499;
const FLAT_FEE = 50;

/**
 * @param {number} total cart total before discounts
 * @param {Array<{ subtotal: number, freeDelivery?: { enabled?: boolean, minOrderAmount?: number } }>} sellers
 * @returns {{ cost: number, freeAbove: number, amountToFree: number, sellerFree: boolean }}
 */
const quoteShipping = (total, sellers = []) => {
  const platformGap = total > PLATFORM_FREE_ABOVE ? 0 : PLATFORM_FREE_ABOVE - total + 1;
  const allOffer = sellers.length > 0 && sellers.every((s) => s.freeDelivery?.enabled);
  // "free on and above X" — reaching X exactly qualifies
  const sellerGap = allOffer
    ? sellers.reduce((sum, s) => sum + Math.max(0, (s.freeDelivery.minOrderAmount || 0) - s.subtotal), 0)
    : Infinity;
  const gap = Math.min(platformGap, sellerGap);
  return {
    cost: gap === 0 ? 0 : FLAT_FEE,
    freeAbove: PLATFORM_FREE_ABOVE,
    amountToFree: gap === Infinity ? 0 : Math.round(gap * 100) / 100,
    sellerFree: gap === 0 && platformGap > 0,
  };
};

module.exports = { quoteShipping, PLATFORM_FREE_ABOVE, FLAT_FEE };
