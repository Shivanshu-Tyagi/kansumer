const mongoose = require('mongoose');

/**
 * One active one-time code per (email, purpose). Codes are stored hashed;
 * documents expire automatically via the TTL index on `expiresAt`.
 */
const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, required: true, enum: ['verify_email', 'reset_password'] },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date },
    consumedAt: { type: Date },
    // Resend throttling
    lastSentAt: { type: Date },
    windowStart: { type: Date },
    sendCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

otpSchema.index({ email: 1, purpose: 1 }, { unique: true });
// Keep documents for a while after expiry so throttling still applies
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 });

module.exports = mongoose.model('Otp', otpSchema);
