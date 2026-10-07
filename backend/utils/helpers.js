const createSlug = (text) => {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
};

const generateSKU = (prefix = 'SKU') => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
};

const parseNumber = (value) => {
  if (typeof value === 'number') return value;
  if (!value) return 0;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0 : parsed;
};

const generateOrderNumber = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `ORD-${timestamp}-${random}`;
};

/** Escape user input before embedding it in a $regex (prevents ReDoS / pattern injection). */
const escapeRegex = (text) =>
  String(text ?? '')
    .slice(0, 100)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Coerce a query-string value to a plain string (arrays/objects become undefined). */
const scalar = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined);

module.exports = {
  escapeRegex,
  scalar,
  createSlug,
  generateSKU,
  parseNumber,
  generateOrderNumber
};