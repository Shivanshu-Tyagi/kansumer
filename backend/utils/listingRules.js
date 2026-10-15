/**
 * What makes a product listing honest enough to publish. One rule set used by
 * create, edit and bulk import, so the seller form, the API and a spreadsheet
 * can't disagree about what's acceptable. The frontend mirrors these (seller
 * utils/listingRules.ts) to show the reason next to the field; this is the
 * copy that actually protects the marketplace.
 */
const MAX_DISCOUNT_PERCENT = 90;
const MIN_TITLE = 5;
const MIN_SUMMARY = 20;
const MIN_DESCRIPTION = 50;

// Claims that belong in a banner, not in a product name. Deliberately narrow:
// "sugar-free", "free-range" and similar are legitimate product words.
const PROMO_TITLE = /(\d+\s*%\s*off)|\b(buy\s*(1|one)\s*get|best\s+price|lowest\s+price|cheapest|hot\s+deal|mega\s+sale|big\s+sale|on\s+sale|flat\s+\d+|limited\s+offer)\b/i;

const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));

const titleProblem = (title) => {
  const t = String(title || '').trim();
  if (t.length < MIN_TITLE) return `The title needs at least ${MIN_TITLE} characters.`;
  if (!/[a-z]/i.test(t)) return 'The title must describe the product in words, not just numbers or symbols.';
  const letters = t.replace(/[^a-z]/gi, '');
  if (letters.length >= 8 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.7) {
    return 'Please don’t write the whole title in capitals.';
  }
  if (/[!?*]{2,}/.test(t)) return 'Remove repeated punctuation (like !!! or ***) from the title.';
  if (PROMO_TITLE.test(t)) return 'Keep offers and price claims out of the title (like “50% off” or “best price”). Use the MRP and price fields instead.';
  return null;
};

/**
 * @param {object} p      Fields being listed/changed.
 * @param {object} opts
 *   requireMrp     — an MRP must be present (create / any pricing change)
 *   requireImages  — at least one photo (create)
 *   check          — which groups to run: { text, pricing, images } (updates only check what they touch)
 */
const listingProblems = (p, opts = {}) => {
  const { requireMrp = false, requireImages = false, check = { text: true, pricing: true, images: true } } = opts;
  const out = [];
  const add = (field, message) => out.push({ field, message });

  if (check.text) {
    if (p.title !== undefined) { const m = titleProblem(p.title); if (m) add('title', m); }
    if (p.shortDescription !== undefined && String(p.shortDescription).trim().length < MIN_SUMMARY) {
      add('shortDescription', `The summary needs at least ${MIN_SUMMARY} characters so customers know what they’re buying.`);
    }
    if (p.longDescription !== undefined && String(p.longDescription).trim().length < MIN_DESCRIPTION) {
      add('longDescription', `The description needs at least ${MIN_DESCRIPTION} characters: materials, size, what’s included.`);
    }
  }

  if (check.pricing) {
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const prices = variants.length ? variants.map((v) => num(v.price)) : [num(p.price)];
    const mrp = num(p.compareAtPrice);

    if (prices.some((x) => !(x > 0))) add(variants.length ? 'variants' : 'price', 'Every price must be greater than ₹0.');
    if (requireMrp && !(mrp > 0)) add('compareAtPrice', 'MRP is required. Enter the maximum retail price printed on the product or its packaging.');
    if (mrp > 0) {
      const highest = Math.max(...prices.filter((x) => x > 0), 0);
      const lowest = Math.min(...prices.filter((x) => x > 0), Infinity);
      if (highest > mrp) {
        add(variants.length ? 'variants' : 'price', `The selling price (₹${highest}) can’t be higher than the MRP (₹${mrp}).`);
      } else if (Number.isFinite(lowest) && (1 - lowest / mrp) * 100 > MAX_DISCOUNT_PERCENT) {
        add('compareAtPrice', `That’s more than ${MAX_DISCOUNT_PERCENT}% off. Check the MRP and price. Discounts this large are usually a typo or an inflated MRP.`);
      }
    }
  }

  if (check.images && requireImages && !(Array.isArray(p.images) && p.images.length > 0)) {
    add('images', 'Add at least one photo of the product.');
  }
  return out;
};

const problemsMessage = (problems) => problems.map((p) => p.message).join(' ');

module.exports = { listingProblems, problemsMessage, MAX_DISCOUNT_PERCENT, MIN_TITLE, MIN_SUMMARY, MIN_DESCRIPTION };
