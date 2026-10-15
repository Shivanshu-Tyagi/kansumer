const User = require('../models/User');
const Brand = require('../models/Brand');

/**
 * Idempotent data fixes applied at startup.
 */
const runBaseMigrations = async () => {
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

// A seller used to be limited to one brand by a unique index on `seller`. Drop it so a seller can own several.
const allowManyBrandsPerSeller = async () => {
  try {
    const indexes = await Brand.collection.indexes();
    const old = indexes.find((i) => i.name === 'seller_1' && i.unique);
    if (!old) return;
    await Brand.collection.dropIndex('seller_1');
    await Brand.collection.createIndex({ seller: 1 });
    console.log('[migrations] brands: removed the one-brand-per-seller unique index');
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') console.error('[migrations] brands index update failed:', error.message);
  }
};

module.exports = { runMigrations: async () => { await runBaseMigrations(); await allowManyBrandsPerSeller(); }, allowManyBrandsPerSeller };
