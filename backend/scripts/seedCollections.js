/**
 * One-off migration: seeds the 3 Collection docs that reproduce exactly
 * what the homepage's hardcoded "Featured brands" / "Featured picks" /
 * "New arrivals" sections showed before Phase B — so switching the
 * homepage over to Collection-driven rendering doesn't regress it.
 *
 * Idempotent (upsert by slug) — safe to run more than once.
 *
 *   node backend/scripts/seedCollections.js
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Collection = require('../models/Collection');

const SEED_COLLECTIONS = [
  {
    slug: 'featured-brands',
    name: 'Featured brands',
    description: "Meet the brands behind what you're browsing",
    entityType: 'brand',
    type: 'rule',
    rule: { limit: 6 },
    displayOrder: 0,
    isActive: true,
  },
  {
    slug: 'featured-picks',
    name: 'Featured picks',
    description: 'Hand-picked by our team this week',
    entityType: 'product',
    type: 'rule',
    rule: { isFeatured: true, limit: 4 },
    displayOrder: 1,
    isActive: true,
  },
  {
    slug: 'new-arrivals',
    name: 'New arrivals',
    description: 'Just added to the marketplace',
    entityType: 'product',
    type: 'rule',
    rule: { sort: 'newest', limit: 4 },
    displayOrder: 2,
    isActive: true,
  },
];

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  for (const seed of SEED_COLLECTIONS) {
    const { slug, ...data } = seed;
    const result = await Collection.findOneAndUpdate(
      { slug },
      { $setOnInsert: { slug, ...data } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    console.log(`${result.slug}: ok`);
  }

  await mongoose.disconnect();
};

run().catch((error) => {
  console.error('Failed to seed collections:', error.message);
  process.exit(1);
});
