const axios = require('axios');

// India Post's public directory. A pincode is only "known" if it lists post offices.
const API = process.env.PINCODE_API_URL || 'https://api.postalpincode.in/pincode';
const FORMAT = /^[1-9][0-9]{5}$/;
const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map(); // pin -> { at, result }  (only definite answers are cached, never outages)

/**
 * @returns {Promise<{ valid: true, city, district, state, areas: string[] } | { valid: false, reason: string } | { valid: null, reason: string }>}
 * valid:null means the directory couldn't be reached — callers must not block the customer on that.
 */
const lookup = async (pin) => {
  pin = String(pin || '').trim();
  if (!FORMAT.test(pin)) return { valid: false, reason: 'Enter a valid 6-digit pincode' };

  const hit = cache.get(pin);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.result;

  let data;
  try {
    ({ data } = await axios.get(`${API}/${pin}`, { timeout: 4000 }));
  } catch (e) {
    return { valid: null, reason: 'Pincode lookup is unavailable right now' };
  }
  const offices = Array.isArray(data) && data[0]?.Status === 'Success' ? data[0].PostOffice || [] : [];
  const result = offices.length
    ? {
        valid: true,
        // District is the town people write on addresses; the post-office "Block" is often a sub-area
        city: offices[0].District,
        district: offices[0].District,
        state: offices[0].State,
        areas: [...new Set(offices.map((o) => o.Name))].slice(0, 20),
      }
    : { valid: false, reason: 'This pincode does not exist' };
  cache.set(pin, { at: Date.now(), result });
  return result;
};

const clearCache = () => cache.clear();

module.exports = { lookup, clearCache, FORMAT };
