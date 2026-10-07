const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Otp = require('../models/Otp');
const mailService = require('./mailService');

/**
 * Email one-time codes for account verification and password reset.
 *
 *  - 6 digits, 10 minute lifetime, max 5 wrong attempts per code
 *  - resend cooldown 60 s, at most 5 codes per email per hour
 *  - codes are stored as HMAC-SHA256 hashes, never in plain text
 */

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const RESET_TOKEN_TTL = '15m';

const TEMPLATE_FOR = {
  verify_email: 'otp_verify_email',
  reset_password: 'otp_reset_password',
};

const httpError = (message, status, extra) => {
  const err = new Error(message);
  err.statusCode = status;
  if (extra) err.details = extra;
  return err;
};

const hashCode = (email, purpose, code) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || '')
    .update(`${email}:${purpose}:${code}`)
    .digest('hex');

const generateCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

/** True when the mail integration can actually deliver codes. */
const isMailReady = async () => {
  const s = await mailService.getSettings();
  return !!(s.enabled && s.apiKey && s.fromAddress);
};

/**
 * Create (or replace) the active code and email it.
 * Returns { expiresAt, resendAvailableAt }.
 */
const issue = async (email, purpose, { name } = {}) => {
  const normalized = String(email).toLowerCase().trim();
  const now = new Date();

  const existing = await Otp.findOne({ email: normalized, purpose });
  if (existing && existing.lastSentAt && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    throw httpError(`Please wait ${wait}s before requesting another code`, 429, { retryAfter: wait });
  }

  let windowStart = existing && existing.windowStart ? existing.windowStart : now;
  let sendCount = existing ? existing.sendCount : 0;
  if (now - windowStart > 60 * 60 * 1000) {
    windowStart = now;
    sendCount = 0;
  }
  if (sendCount >= MAX_SENDS_PER_HOUR) {
    throw httpError('Too many codes requested. Please try again in an hour.', 429);
  }

  const code = generateCode();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await Otp.findOneAndUpdate(
    { email: normalized, purpose },
    {
      $set: {
        codeHash: hashCode(normalized, purpose, code),
        expiresAt,
        attempts: 0,
        verifiedAt: null,
        consumedAt: null,
        lastSentAt: now,
        windowStart,
        sendCount: sendCount + 1,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  const result = await mailService.notify(TEMPLATE_FOR[purpose], {
    to: normalized,
    toName: name,
    data: { user: { name: name || '', email: normalized }, code, expiresInMinutes: OTP_TTL_MS / 60000 },
  });
  if (!result.sent) {
    throw httpError('We could not send the verification email right now. Please try again shortly.', 503);
  }

  return { expiresAt, resendAvailableAt: new Date(now.getTime() + RESEND_COOLDOWN_MS) };
};

/**
 * Check a code. With `consume: true` the code is burnt on success; otherwise it
 * is marked verified so a follow-up step (password reset) can use it.
 */
const verify = async (email, purpose, code, { consume = true } = {}) => {
  const normalized = String(email).toLowerCase().trim();
  const doc = await Otp.findOne({ email: normalized, purpose });

  if (!doc || doc.consumedAt) {
    throw httpError('No active code found. Please request a new one.', 400);
  }
  if (doc.expiresAt < new Date()) {
    throw httpError('This code has expired. Please request a new one.', 400);
  }
  if (doc.attempts >= MAX_ATTEMPTS) {
    throw httpError('Too many incorrect attempts. Please request a new code.', 429);
  }

  const expected = Buffer.from(doc.codeHash, 'hex');
  const given = Buffer.from(hashCode(normalized, purpose, String(code).trim()), 'hex');
  const ok = expected.length === given.length && crypto.timingSafeEqual(expected, given);

  if (!ok) {
    doc.attempts += 1;
    await doc.save();
    const left = MAX_ATTEMPTS - doc.attempts;
    throw httpError(
      left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many incorrect attempts. Please request a new code.',
      400,
    );
  }

  doc.verifiedAt = new Date();
  if (consume) doc.consumedAt = new Date();
  await doc.save();
  return doc;
};

/** Short-lived token proving the reset code was verified (single use). */
const signResetToken = (otpDoc, user) =>
  jwt.sign(
    {
      kind: 'password_reset',
      otp: String(otpDoc._id),
      uid: String(user._id),
      // Binding to the current hash makes the token useless once the password changes
      fp: crypto.createHash('sha256').update(user.password || '').digest('hex').slice(0, 16),
    },
    process.env.JWT_SECRET,
    { expiresIn: RESET_TOKEN_TTL },
  );

const verifyResetToken = (token) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.kind !== 'password_reset') throw new Error('wrong kind');
    return decoded;
  } catch (_) {
    throw httpError('This password reset link has expired. Please start again.', 401);
  }
};

/** Burn a verified reset code after the password has been changed. */
const consume = async (otpId) => {
  await Otp.updateOne({ _id: otpId }, { $set: { consumedAt: new Date() } });
};

const getById = (id) => Otp.findById(id);

module.exports = {
  issue,
  verify,
  consume,
  getById,
  isMailReady,
  signResetToken,
  verifyResetToken,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
};
