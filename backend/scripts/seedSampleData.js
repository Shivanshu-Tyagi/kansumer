/**
 * Adds realistic sample data (sellers, verified brands, products across
 * real taxonomy categories, and approved reviews) to whatever database
 * MONGODB_URI points at — for local dev only, so the storefront (mega-menu,
 * category directory, brand index, search, PLP pagination) has enough real
 * variety to actually demonstrate itself instead of showing 2 products.
 *
 * Every product uses an exact category/subcategory string from
 * user/src/app/data/categories.js so mega-menu links, PLP category
 * filters, and the homepage's "real product image per category" lookup
 * all actually match. Product images are generated placeholder tiles
 * (utils/placeholderImage.js — deterministic per SKU, no network) saved through the existing storageService
 * abstraction — respects STORAGE_PROVIDER (local disk or S3) exactly like
 * a real seller upload would.
 *
 * Idempotent: upserts by slug/sku/email, safe to re-run.
 *
 *   node backend/scripts/seedSampleData.js
 */
const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');
const Brand = require('../models/Brand');
const Product = require('../models/Product');
const Review = require('../models/Review');
const storageService = require('../services/storageService');
const { recomputeProductRating } = require('../services/reviewService');
const { renderPlaceholder } = require('../utils/placeholderImage');

const slugify = (s) =>
  s.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const imageCache = new Map();
/** Renders a deterministic placeholder tile once per seed value and saves it through storageService (so it respects local/S3 exactly like a real upload). Returns the bare filename Product.images expects. */
const fetchProductImage = async (seed, title, brandName) => {
  if (imageCache.has(seed)) return imageCache.get(seed);
  const filename = `product-seed-${seed}.jpg`;
  await storageService.saveBuffer(await renderPlaceholder({ title, brand: brandName, seed }), filename, 'image/jpeg');
  imageCache.set(seed, filename);
  console.log(`  image ok: ${filename}`);
  return filename;
};

const upsertSeller = async ({ name, email, businessName }) => {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name,
      email,
      password: 'SellerPass123!',
      role: 'seller',
      businessName,
      sellerStatus: 'approved',
      emailVerified: true,
    });
    console.log(`seller created: ${email}`);
  }
  return user;
};

const upsertBrand = async (seller, data) => {
  const slug = slugify(data.name);
  let brand = await Brand.findOne({ slug });
  if (!brand) {
    brand = await Brand.create({
      seller: seller._id,
      slug,
      verificationStatus: 'verified',
      isActive: true,
      approvedAt: data.approvedAt || new Date('2025-11-01'),
      ...data,
    });
    console.log(`brand created: ${data.name}`);
  }
  return brand;
};

const upsertProduct = async (brand, seller, data) => {
  const existing = await Product.findOne({ sku: data.sku });
  if (existing) return existing;
  const filename = await fetchProductImage(data.sku.toLowerCase(), data.title, brand.name);
  const product = await Product.create({
    brand: brand._id,
    seller: seller._id,
    slug: slugify(data.title),
    images: [filename],
    status: 'approved',
    isActive: true,
    lowStockThreshold: 10,
    ...data,
  });
  console.log(`product created: ${data.title} (${data.sku})`);
  return product;
};

const upsertCustomer = async ({ name, email }) => {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, password: 'CustomerPass123!', role: 'user', emailVerified: true });
    console.log(`customer created: ${email}`);
  }
  return user;
};

const addReview = async (product, user, rating, comment) => {
  const existing = await Review.findOne({ product: product._id, user: user._id });
  if (existing) return;
  await Review.create({ product: product._id, user: user._id, rating, comment, status: 'approved' });
  await recomputeProductRating(product._id);
  console.log(`  review added on ${product.title} by ${user.name}`);
};

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected. Seeding sample data...\n');

  // --- Sellers & brands -----------------------------------------------
  const terraSeller = await upsertSeller({ name: 'Meera Iyer', email: 'meera@terraloom.example.com', businessName: 'Terra & Loom' });
  const terra = await upsertBrand(terraSeller, {
    name: 'Terra & Loom',
    description: 'Slow-made home goods — natural fibers, small batches.',
    story: 'Terra & Loom started in a single Jaipur workshop making linen for local homes. Every piece is still cut and finished by hand in small batches, not mass-produced.',
    category: 'Home & Living',
    isCurated: true,
    curationNote: 'Genuinely small-batch — we checked the workshop ourselves.',
  });

  const northwindSeller = await upsertSeller({ name: 'Karan Bedi', email: 'karan@northwindoutdoors.example.com', businessName: 'Northwind Outdoors' });
  const northwind = await upsertBrand(northwindSeller, {
    name: 'Northwind Outdoors',
    description: 'Gear built for people who actually train outdoors.',
    story: 'Founded by two trail runners who got tired of gear that only looked good in a gym mirror. Everything here is tested outside first.',
    category: 'Sports & Fitness',
    isSpotlighted: true,
    spotlightHeadline: 'Meet Northwind Outdoors',
    spotlightNote: 'Trail-tested gear from a brand that trains outside, not just in a studio.',
  });

  const pureSeller = await upsertSeller({ name: 'Nisha Patel', email: 'nisha@pureorigins.example.com', businessName: 'Pure Origins' });
  const pure = await upsertBrand(pureSeller, {
    name: 'Pure Origins',
    description: 'Simple, honestly-labeled personal care.',
    story: 'Pure Origins lists every ingredient on the front of the pack, not buried on the back — a small thing that took a full year of reformulating to get right.',
    category: 'Health & Beauty',
  });

  // Existing brands (from the 2026-09 seed) — resolve so we can add more
  // real products to them without touching what's already there.
  const dupers = await Brand.findOne({ slug: 'dupers-apparel' });
  const duperSeller = dupers && (await User.findById(dupers.seller));
  const secondBrand = await Brand.findOne({ slug: 'second-brand-co' });
  const secondBrandSeller = secondBrand && (await User.findById(secondBrand.seller));

  // --- Products ----------------------------------------------------------
  console.log('\nSeeding products...');

  await upsertProduct(terra, terraSeller, {
    title: 'Hand-Poured Soy Candle Set',
    shortDescription: 'Three-scent set, hand-poured in small batches.',
    longDescription: 'A set of three soy wax candles — sandalwood, fig, and cedar — hand-poured in small batches with cotton wicks. Roughly 40 hours burn time each.',
    category: 'Home, Decor, Furniture & Garden',
    subcategory: 'Candles & Fragrances',
    sku: 'TL-CANDLE-01',
    price: 799,
    compareAtPrice: 999,
    stock: 40,
  });
  await upsertProduct(terra, terraSeller, {
    title: 'Linen Cushion Cover (Set of 2)',
    shortDescription: 'Stonewashed pure linen, 45x45cm.',
    longDescription: 'Two stonewashed pure-linen cushion covers, 45x45cm, finished with a hidden zip closure. Machine washable, softens further with every wash.',
    category: 'Home, Decor, Furniture & Garden',
    subcategory: 'Cushion Covers',
    sku: 'TL-CUSHION-01',
    price: 1299,
    stock: 25,
  });
  await upsertProduct(terra, terraSeller, {
    title: 'Handwoven Cotton Rug',
    shortDescription: 'Handwoven on a traditional loom, 3x5 ft.',
    longDescription: 'A 3x5 ft cotton rug handwoven on a traditional pit loom by a family workshop in Panipat. No two rugs are pixel-identical — that unevenness is the weave, not a defect.',
    category: 'Home, Decor, Furniture & Garden',
    subcategory: 'Rugs & Doormats',
    sku: 'TL-RUG-01',
    price: 2499,
    compareAtPrice: 2999,
    stock: 8,
  });
  await upsertProduct(terra, terraSeller, {
    title: 'Ceramic Table Vase',
    shortDescription: 'Wheel-thrown stoneware, matte glaze.',
    longDescription: 'A wheel-thrown stoneware vase with a matte reactive glaze — each one fires slightly differently, so the exact glaze pattern varies piece to piece.',
    category: 'Home, Decor, Furniture & Garden',
    subcategory: 'Home Decor',
    sku: 'TL-VASE-01',
    price: 1099,
    stock: 30,
    isFeatured: true,
  });

  await upsertProduct(northwind, northwindSeller, {
    title: 'Adjustable Dumbbell Set',
    shortDescription: '5-25kg per dumbbell, quick-lock plates.',
    longDescription: 'A pair of adjustable dumbbells, 5-25kg each in 2.5kg increments, with a quick-lock dial so you can change weight between sets in under 10 seconds.',
    category: 'Sports, Gym & Sporting Equipment',
    subcategory: 'Gym Equipment',
    sku: 'NW-DUMBBELL-01',
    price: 3499,
    stock: 15,
    isFeatured: true,
  });
  await upsertProduct(northwind, northwindSeller, {
    title: 'Trail Running Shoes',
    shortDescription: 'Lugged outsole, built for loose terrain.',
    longDescription: 'A trail running shoe with an aggressive lugged outsole and a rock plate underfoot, built for loose gravel and root-heavy trails rather than road running.',
    category: 'Sports, Gym & Sporting Equipment',
    subcategory: 'Sports Footwear',
    sku: 'NW-SHOE-01',
    price: 2199,
    compareAtPrice: 2799,
    stock: 22,
  });
  await upsertProduct(northwind, northwindSeller, {
    title: 'Badminton Racquet Pro',
    shortDescription: '78g graphite frame, medium flex.',
    longDescription: 'A 78g full-graphite racquet with a medium-flex shaft, strung at 24lbs out of the box. Comes with a half-length cover, not a full bag.',
    category: 'Sports, Gym & Sporting Equipment',
    subcategory: 'Cricket & Badminton Equipment',
    sku: 'NW-RACQUET-01',
    price: 1599,
    stock: 18,
  });
  await upsertProduct(northwind, northwindSeller, {
    title: 'Yoga Mat Premium',
    shortDescription: '6mm natural rubber, closed-cell surface.',
    longDescription: 'A 6mm natural rubber mat with a closed-cell surface that resists sweat absorption over time, unlike foam mats that start smelling after a few months of real use.',
    category: 'Sports, Gym & Sporting Equipment',
    subcategory: 'Gym Equipment',
    sku: 'NW-YOGAMAT-01',
    price: 899,
    stock: 5,
    isEditorsPick: true,
    editorsNote: 'We tested this daily for three weeks — still no delamination at the edges.',
  });

  await upsertProduct(pure, pureSeller, {
    title: 'Multivitamin Daily Capsules',
    shortDescription: '30-day supply, third-party tested.',
    longDescription: 'A once-daily multivitamin, 30 capsules per bottle, third-party tested for heavy metals — the certificate of analysis batch number is printed on the box.',
    category: 'Health, Beauty & Personal Care',
    subcategory: 'Vitamins & Supplements',
    sku: 'PO-MULTIVIT-01',
    price: 649,
    stock: 60,
    isFeatured: true,
  });
  await upsertProduct(pure, pureSeller, {
    title: 'Citrus Bloom Eau de Parfum',
    shortDescription: '50ml, bergamot and white tea.',
    longDescription: 'A 50ml eau de parfum built around bergamot and white tea with a soft musk base — lasts roughly 5-6 hours on skin.',
    category: 'Health, Beauty & Personal Care',
    subcategory: 'Fragrances',
    sku: 'PO-PARFUM-01',
    price: 1899,
    compareAtPrice: 2299,
    stock: 12,
  });
  await upsertProduct(pure, pureSeller, {
    title: 'Charcoal Detox Face Wash',
    shortDescription: '100ml, activated charcoal, sulfate-free.',
    longDescription: 'A sulfate-free gel face wash with activated charcoal for oily/combination skin. No added fragrance — a deliberate choice for sensitive skin, not an oversight.',
    category: 'Health, Beauty & Personal Care',
    subcategory: 'Face Wash',
    sku: 'PO-FACEWASH-01',
    price: 399,
    stock: 45,
  });
  await upsertProduct(pure, pureSeller, {
    title: 'Argan Oil Hair Serum',
    shortDescription: '50ml, cold-pressed argan oil.',
    longDescription: 'A lightweight hair serum built on cold-pressed argan oil — a few drops on damp hair before drying, not meant to be used on a fully dry scalp.',
    category: 'Health, Beauty & Personal Care',
    subcategory: 'Haircare & Bath',
    sku: 'PO-SERUM-01',
    price: 749,
    stock: 20,
    isEditorsPick: true,
    editorsNote: "Doesn't leave the greasy residue most argan serums do at this price.",
  });

  if (dupers && duperSeller) {
    await upsertProduct(dupers, duperSeller, {
      title: 'Denim Jacket',
      shortDescription: 'Mid-wash, unlined, cotton denim.',
      longDescription: 'A mid-wash cotton denim jacket, unlined for three-season wear, with a classic point collar and button front.',
      category: 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes',
      subcategory: 'Sweatshirts & Jackets',
      sku: 'DA-JACKET-01',
      price: 2199,
      stock: 14,
      isFeatured: true,
    });
    await upsertProduct(dupers, duperSeller, {
      title: 'Leather Wallet',
      shortDescription: 'Full-grain leather, 6-card slots.',
      longDescription: 'A bifold wallet in full-grain leather with 6 card slots and a note compartment. Develops a real patina with use rather than staying flat and glossy.',
      category: 'Clothing, Fashion, Accessories, Jewellery, Luggage & Shoes',
      subcategory: 'Wallets',
      sku: 'DA-WALLET-01',
      price: 899,
      compareAtPrice: 1199,
      stock: 30,
    });
  }

  if (secondBrand && secondBrandSeller) {
    await upsertProduct(secondBrand, secondBrandSeller, {
      title: 'Smart Watch Series X',
      shortDescription: 'AMOLED display, 7-day battery.',
      longDescription: 'A 1.4" AMOLED smartwatch with a real 7-day battery life under normal use (not a marketing-only claim), heart-rate and SpO2 sensors, and 5ATM water resistance.',
      category: 'Electronics & Accessories',
      subcategory: 'Smart Watches',
      sku: 'SB-WATCH-01',
      price: 4999,
      stock: 10,
      isFeatured: true,
    });
    await upsertProduct(secondBrand, secondBrandSeller, {
      title: 'Portable Bluetooth Speaker',
      shortDescription: 'IPX7 waterproof, 12-hour battery.',
      longDescription: 'An IPX7 waterproof Bluetooth speaker rated for 12 hours of playback at moderate volume, with a USB-C charging port and a built-in carabiner clip.',
      category: 'Electronics & Accessories',
      subcategory: 'Speakers',
      sku: 'SB-SPEAKER-01',
      price: 1799,
      compareAtPrice: 2199,
      stock: 25,
    });
  }

  // --- Reviews -------------------------------------------------------
  console.log('\nSeeding reviews...');
  const priya = await upsertCustomer({ name: 'Priya Sharma', email: 'priya.sharma@example.com' });
  const arjun = await upsertCustomer({ name: 'Arjun Mehta', email: 'arjun.mehta@example.com' });

  const reviewPlan = [
    ['TL-CANDLE-01', priya, 5, 'The fig scent is genuinely not overpowering — burns evenly too.'],
    ['TL-VASE-01', arjun, 4, 'Glaze pattern on mine is more blue than the photo, but still nice.'],
    ['NW-DUMBBELL-01', arjun, 5, 'The quick-lock dial actually works after 2 months of daily use.'],
    ['NW-SHOE-01', priya, 4, 'Great grip on wet trail sections, sizing runs slightly small.'],
    ['NW-YOGAMAT-01', priya, 5, 'No smell at all, unlike my last two foam mats.'],
    ['PO-MULTIVIT-01', arjun, 4, 'No aftertaste, easy to swallow. Wish the bottle was bigger.'],
    ['PO-SERUM-01', priya, 5, 'Finally a serum that does not make my hair look wet all day.'],
    ['DA-JACKET-01', arjun, 4, 'True to size, denim is heavier than I expected in a good way.'],
  ];
  for (const [sku, user, rating, comment] of reviewPlan) {
    const product = await Product.findOne({ sku });
    if (product) await addReview(product, user, rating, comment);
  }

  console.log('\nDone.');
  process.exit(0);
};

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
