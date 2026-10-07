/**
 * Re-renders the placeholder tile for every seeded product (image filename
 * product-seed-*.jpg) in place, so existing dev databases pick up the new
 * placeholders without re-seeding. Same filenames → DB references unchanged.
 *
 *   node backend/scripts/regenerateSeedImages.js
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Product = require('../models/Product');
require('../models/Brand');
const storageService = require('../services/storageService');
const { renderPlaceholder } = require('../utils/placeholderImage');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const products = await Product.find({ 'images.0': /^product-seed-/ }).populate('brand', 'name');
  for (const p of products) {
    const filename = p.images[0];
    const seed = filename.replace(/^product-seed-/, '').replace(/\.jpg$/, '');
    await storageService.saveBuffer(await renderPlaceholder({ title: p.title, brand: p.brand?.name, seed }), filename, 'image/jpeg');
    console.log(`regenerated ${filename} — ${p.title}`);
  }
  console.log(`${products.length} images regenerated`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
