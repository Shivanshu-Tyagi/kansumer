/**
 * Mirror of backend utils/listingRules.js — keep the two in step. The backend
 * copy is the one that enforces; this one lets the form say what's wrong next
 * to the field, before the seller submits.
 */
export const MAX_DISCOUNT_PERCENT = 90;
export const MIN_TITLE = 5;
export const MIN_SUMMARY = 20;
export const MIN_DESCRIPTION = 50;

export interface ListingProblem {
  field: 'title' | 'shortDescription' | 'longDescription' | 'price' | 'compareAtPrice' | 'variants' | 'images';
  message: string;
}

// Narrow on purpose: "sugar-free" or "BPA free" are legitimate product words
const PROMO_TITLE = /(\d+\s*%\s*off)|\b(buy\s*(1|one)\s*get|best\s+price|lowest\s+price|cheapest|hot\s+deal|mega\s+sale|big\s+sale|on\s+sale|flat\s+\d+|limited\s+offer)\b/i;

const num = (v: unknown) => (v === undefined || v === null || v === '' ? NaN : Number(v));

const titleProblem = (title: string): string | null => {
  const t = title.trim();
  if (t.length < MIN_TITLE) return `The title needs at least ${MIN_TITLE} characters.`;
  if (!/[a-z]/i.test(t)) return 'The title must describe the product in words, not just numbers or symbols.';
  const letters = t.replace(/[^a-z]/gi, '');
  if (letters.length >= 8 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.7) return 'Please don’t write the whole title in capitals.';
  if (/[!?*]{2,}/.test(t)) return 'Remove repeated punctuation (like !!! or ***) from the title.';
  if (PROMO_TITLE.test(t)) return 'Keep offers and price claims out of the title (like “50% off” or “best price”). Use the MRP and price fields instead.';
  return null;
};

export function listingProblems(p: {
  title: string;
  shortDescription: string;
  longDescription: string;
  price: string;
  compareAtPrice: string;
  /** Variant prices when the product has options, otherwise empty */
  variantPrices: string[];
  photoCount: number;
}): ListingProblem[] {
  const out: ListingProblem[] = [];
  const add = (field: ListingProblem['field'], message: string) => out.push({ field, message });

  const t = titleProblem(p.title);
  if (t) add('title', t);
  if (p.shortDescription.trim().length < MIN_SUMMARY) add('shortDescription', `The summary needs at least ${MIN_SUMMARY} characters so customers know what they’re buying.`);
  if (p.longDescription.trim().length < MIN_DESCRIPTION) add('longDescription', `The description needs at least ${MIN_DESCRIPTION} characters: materials, size, what’s included.`);

  const hasVariants = p.variantPrices.length > 0;
  const prices = (hasVariants ? p.variantPrices : [p.price]).map(num);
  const mrp = num(p.compareAtPrice);
  const priceField = hasVariants ? 'variants' : 'price';

  if (prices.some((x) => !(x > 0))) add(priceField, hasVariants ? 'Every option needs a price greater than ₹0.' : 'Enter a selling price greater than ₹0.');
  if (!(mrp > 0)) {
    add('compareAtPrice', 'MRP is required. Enter the maximum retail price printed on the product or its packaging.');
  } else {
    const valid = prices.filter((x) => x > 0);
    if (valid.length) {
      const highest = Math.max(...valid);
      const lowest = Math.min(...valid);
      if (highest > mrp) add(priceField, `The selling price (₹${highest}) can’t be higher than the MRP (₹${mrp}).`);
      else if ((1 - lowest / mrp) * 100 > MAX_DISCOUNT_PERCENT) add('compareAtPrice', `That’s more than ${MAX_DISCOUNT_PERCENT}% off. Check the MRP and price. Discounts this large are usually a typo or an inflated MRP.`);
    }
  }
  if (p.photoCount < 1) add('images', 'Add at least one photo of the product.');
  return out;
}
