const crypto = require('crypto');

/**
 * AES-256-GCM encryption for secrets stored in the database (e.g. third-party
 * API keys entered through the admin panel).
 *
 * The key is taken from SETTINGS_ENCRYPTION_KEY; if that is not set we fall
 * back to a key derived from JWT_SECRET (with a warning) so development keeps
 * working. Rotating the key makes previously stored secrets unreadable - they
 * simply have to be re-entered in the admin panel.
 */
const PREFIX = 'enc:v1:';
let warned = false;

const getKey = () => {
  let source = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!source) {
    source = `settings:${process.env.JWT_SECRET || ''}`;
    if (!warned) {
      warned = true;
      console.warn('[secretBox] SETTINGS_ENCRYPTION_KEY is not set; deriving the key from JWT_SECRET. ' +
        'Set a dedicated SETTINGS_ENCRYPTION_KEY so rotating JWT_SECRET does not invalidate stored API keys.');
    }
  }
  return crypto.createHash('sha256').update(String(source)).digest();
};

const encrypt = (plain) => {
  if (plain === undefined || plain === null || plain === '') return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, data]).toString('base64');
};

/** Returns the plaintext, or null when the value is missing / cannot be decrypted. */
const decrypt = (stored) => {
  if (!stored || typeof stored !== 'string' || !stored.startsWith(PREFIX)) return null;
  try {
    const buf = Buffer.from(stored.slice(PREFIX.length), 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch (_) {
    return null;
  }
};

/** "••••1234" style hint that never reveals more than the last 4 characters. */
const hint = (plain) => {
  if (!plain) return '';
  const tail = String(plain).slice(-4);
  return `••••••••${tail}`;
};

module.exports = { encrypt, decrypt, hint };
