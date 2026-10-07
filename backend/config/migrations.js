const User = require('../models/User');

/**
 * Idempotent data fixes applied at startup.
 */
const runMigrations = async () => {
  // Accounts created before email verification existed are treated as verified,
  // otherwise every existing customer/seller would be locked out.
  const res = await User.updateMany(
    { emailVerified: { $exists: false } },
    { $set: { emailVerified: true } },
  );
  if (res.modifiedCount) {
    console.log(`[migrations] marked ${res.modifiedCount} existing account(s) as email-verified`);
  }
};

module.exports = { runMigrations };
