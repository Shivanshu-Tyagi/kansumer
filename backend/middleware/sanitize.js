/**
 * Strips MongoDB operator-injection vectors from user input: any object key
 * that starts with "$" or contains "." is removed from req.body, req.query and
 * req.params (recursively). This prevents payloads such as
 *   { "email": { "$gt": "" } }   or   ?category[$ne]=x
 * from reaching Mongoose queries.
 */
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const clean = (value, depth = 0) => {
  if (depth > 10) return value;
  if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
  if (!isPlainObject(value)) return value;

  const out = {};
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) continue;
    out[key] = clean(value[key], depth + 1);
  }
  return out;
};

const mongoSanitize = (req, res, next) => {
  if (req.body) req.body = clean(req.body);
  if (req.params) req.params = clean(req.params);
  if (req.query) {
    // req.query may be a getter-backed object; mutate it in place.
    const cleaned = clean(req.query);
    Object.keys(req.query).forEach((k) => delete req.query[k]);
    Object.assign(req.query, cleaned);
  }
  next();
};

module.exports = mongoSanitize;
