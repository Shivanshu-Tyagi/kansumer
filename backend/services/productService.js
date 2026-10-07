const Product = require('../models/Product');
const Brand = require('../models/Brand');
const returnService = require('./returnService');
const mongoose = require('mongoose');
const { createSlug, parseNumber, escapeRegex, scalar } = require('../utils/helpers');

/**
 * Resolve which seller + brand a new product belongs to.
 * - Seller callers always get their own account's brand — sellerId/brandId
 *   in the request body are ignored so a seller can never list under a
 *   brand they don't own.
 * - Admin callers must name both explicitly (creating on a seller's behalf);
 *   the named brand must actually belong to the named seller.
 * Either way the brand must be verified and active before it can list.
 */
const resolveSellerAndBrand = async (productData, actor) => {
  let sellerId;
  let brand;

  if (actor.userType === 'seller') {
    sellerId = actor.user._id;
    brand = await Brand.findOne({ seller: sellerId });
  } else {
    sellerId = productData.sellerId;
    if (!sellerId || !productData.brandId) {
      const error = new Error('sellerId and brandId are required');
      error.status = 400;
      throw error;
    }
    brand = await Brand.findById(productData.brandId);
    if (!brand || brand.seller.toString() !== sellerId.toString()) {
      const error = new Error('brandId does not belong to sellerId');
      error.status = 400;
      throw error;
    }
  }

  if (!brand) {
    const error = new Error('Create your brand profile and wait for admin verification before listing products');
    error.status = 403;
    throw error;
  }
  if (brand.verificationStatus !== 'verified' || !brand.isActive) {
    const error = new Error('Your brand must be verified by admin before you can list products');
    error.status = 403;
    throw error;
  }

  return { sellerId, brandId: brand._id };
};

// Variant SKUs must be unique platform-wide, and never collide with any
// product's own SKU (the same rule a product's SKU already has).
const assertVariantSkusFree = async (variants, excludeProductId) => {
  if (!variants || !variants.length) return;
  const skus = variants.map((v) => String(v.sku).toUpperCase());
  const notThis = excludeProductId ? { _id: { $ne: excludeProductId } } : {};
  const clash = await Product.findOne({ ...notThis, $or: [{ sku: { $in: skus } }, { 'variants.sku': { $in: skus } }] }).select('sku').lean();
  if (clash) throw new Error('One of the variant SKUs is already used by another product');
};

const createProduct = async (productData, actor) => {
  const { title, sku, slug } = productData;

  const existingSku = await Product.findOne({ sku: sku.toUpperCase() });
  if (existingSku) {
    throw new Error('Product with this SKU already exists');
  }

  const existingSlug = await Product.findOne({ slug: slug || createSlug(title) });
  if (existingSlug) {
    throw new Error('Product with this slug already exists');
  }

  await assertVariantSkusFree(productData.variants);
  const { sellerId, brandId } = await resolveSellerAndBrand(productData, actor);

  const { sellerId: _ignoredSellerId, brandId: _ignoredBrandId, ...rest } = productData;

  const product = await Product.create({
    ...rest,
    sku: sku.toUpperCase(),
    slug: slug || createSlug(title),
    seller: sellerId,
    brand: brandId
  });

  return product;
};

const getProducts = async (query, sellerId = null, { isStaff = false } = {}) => {
  const {
    page = 1,
    limit = 20,
    search,
    category,
    subcategory,
    brand,
    minPrice,
    maxPrice,
    isFeatured,
    isActive = true,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = query;

  const filter = {};

  if (sellerId) {
    filter.seller = sellerId;
  }

  // Public browse/search only ever shows approved products. Sellers (their
  // own catalog) and admin (the moderation queue) still see every status —
  // before this, a product an admin rejected stayed listed and buyable
  // because reject only ever set `status`, and this query never read it.
  if (!sellerId && !isStaff) {
    filter.status = 'approved';
  }

  if (scalar(search)) {
    const safe = escapeRegex(scalar(search));
    // A Mongo text index also exists on title/shortDescription/longDescription
    // (see Product.js), but $text can't be combined with other $or clauses in
    // the same filter and would change default sort semantics via textScore
    // — regex keeps this composable with every other filter below.
    filter.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { sku: { $regex: safe, $options: 'i' } },
      { shortDescription: { $regex: safe, $options: 'i' } },
      { longDescription: { $regex: safe, $options: 'i' } }
    ];
  }

  if (scalar(category)) filter.category = scalar(category);
  if (scalar(subcategory)) filter.subcategory = scalar(subcategory);
  // brand is now a Brand._id reference (see storefront route), not free text
  if (scalar(brand)) filter.brand = scalar(brand);
  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = parseNumber(minPrice);
    if (maxPrice) filter.price.$lte = parseNumber(maxPrice);
  }
  if (isFeatured !== undefined) filter.isFeatured = isFeatured === 'true';
  
  if (query.isActive !== undefined) {
    if (query.isActive !== 'all') {
      filter.isActive = query.isActive === 'true';
    }
  } else if (!sellerId) {
    filter.isActive = true;
  }

  const SORTABLE = new Set(['createdAt', 'updatedAt', 'price', 'title', 'stock', 'rating']);
  const sortField = SORTABLE.has(sortBy) ? sortBy : 'createdAt';
  const pageNum = Math.max(1, parseNumber(page) || 1);
  const limitNum = Math.min(100, Math.max(1, parseNumber(limit) || 20));

  const total = await Product.countDocuments(filter);
  const products = await Product.find(filter)
    .populate('brand', 'name slug logo verificationStatus isCurated curationNote')
    .sort({ [sortField]: sortOrder === 'asc' ? 1 : -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum);

  return {
    products,
    pagination: {
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      limit: limitNum
    }
  };
};

/**
 * Counts for the storefront's filter sidebar. Each dimension is counted with
 * every OTHER active filter applied (search, price, featured, and the other
 * dimension) but not its own, so picking a category doesn't collapse the
 * category list to just that one entry. Public: approved + active only.
 */
const getFacets = async (query = {}) => {
  const { search, category, brand, minPrice, maxPrice, isFeatured } = query;
  const base = { status: 'approved', isActive: true };

  if (scalar(search)) {
    const safe = escapeRegex(scalar(search));
    base.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { sku: { $regex: safe, $options: 'i' } },
      { shortDescription: { $regex: safe, $options: 'i' } },
      { longDescription: { $regex: safe, $options: 'i' } }
    ];
  }
  if (minPrice || maxPrice) {
    base.price = {};
    if (minPrice) base.price.$gte = parseNumber(minPrice);
    if (maxPrice) base.price.$lte = parseNumber(maxPrice);
  }
  if (isFeatured !== undefined) base.isFeatured = isFeatured === 'true';

  const categoryMatch = { ...base };
  if (scalar(brand) && mongoose.isValidObjectId(scalar(brand))) categoryMatch.brand = new mongoose.Types.ObjectId(scalar(brand));
  const brandMatch = { ...base };
  if (scalar(category)) brandMatch.category = scalar(category);

  const [categories, brands] = await Promise.all([
    Product.aggregate([
      { $match: categoryMatch },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Product.aggregate([
      { $match: brandMatch },
      { $group: { _id: '$brand', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ])
  ]);

  return {
    categories: categories.map((c) => ({ category: c._id, count: c.count })),
    brands: brands.map((b) => ({ brand: String(b._id), count: b.count }))
  };
};

// Attaches the seller's REAL configured return window (used by the actual
// return flow — see services/returnService.js) as a plain response field,
// not a schema field — the product detail page used to show a hardcoded
// "30 day returns" claim that didn't match this (a seller's real default is
// 7 days, and it's configurable per seller), which is exactly the kind of
// fabricated-but-plausible claim that erodes trust once a customer notices.
const withReturnWindow = async (product) => {
  // flattenMaps: variants' optionValues is a Mongoose Map, which JSON-serializes to {} unless flattened
  const plain = product.toObject ? product.toObject({ flattenMaps: true }) : product;
  const sellerId = plain.seller?._id || plain.seller;
  plain.returnWindowDays = sellerId ? await returnService.returnWindowDaysFor(sellerId) : null;
  return plain;
};

const getProductById = async (id) => {
  const product = await Product.findById(id)
    .populate('seller', 'name businessName email')
    .populate('brand', 'name slug logo verificationStatus isCurated curationNote');
  if (!product) {
    throw new Error('Product not found');
  }
  return withReturnWindow(product);
};

const getProductBySlug = async (slug) => {
  const product = await Product.findOne({ slug }).populate('brand', 'name slug logo verificationStatus isCurated curationNote');
  if (!product) {
    throw new Error('Product not found');
  }
  return withReturnWindow(product);
};

const updateProduct = async (id, updateData, user) => {
  const product = await Product.findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.status = 404;
    throw error;
  }

  // Check ownership if user is a seller
  if (user && user.role === 'seller' && product.seller.toString() !== user._id.toString()) {
    const error = new Error('You do not have permission to update this product');
    error.status = 403;
    throw error;
  }

  if (updateData.sku && updateData.sku !== product.sku) {
    const existingSku = await Product.findOne({ sku: updateData.sku.toUpperCase() });
    if (existingSku) {
      throw new Error('SKU already exists');
    }
  }

  if (updateData.slug && updateData.slug !== product.slug) {
    const existingSlug = await Product.findOne({ slug: updateData.slug });
    if (existingSlug) {
      throw new Error('Slug already exists');
    }
  }

  if (updateData.variants) await assertVariantSkusFree(updateData.variants, product._id);

  // Fields that can never be changed through an update payload —
  // a product's seller and brand are fixed at creation
  delete updateData.seller;
  delete updateData.brand;
  delete updateData.sellerId;
  delete updateData.brandId;
  delete updateData._id;

  Object.assign(product, updateData);
  await product.save();
  return product;
};

const deleteProduct = async (id, user) => {
  const product = await Product.findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.status = 404;
    throw error;
  }

  // Check ownership if user is a seller
  if (user && user.role === 'seller' && product.seller.toString() !== user._id.toString()) {
    const error = new Error('You do not have permission to delete this product');
    error.status = 403;
    throw error;
  }

  await product.deleteOne();
  return { message: 'Product deleted successfully' };
};

const getCategories = async () => {
  const categories = await Product.distinct('category');
  return categories;
};

const getBrands = async () => {
  // Verified, active brands only — this powers public brand filters/directories.
  const brands = await Brand.find({ verificationStatus: 'verified', isActive: true })
    .select('name slug logo category')
    .sort({ name: 1 });
  return brands;
};

/** Storefront home page rail: seller/admin-curated highlights (Product.isFeatured). */
const getFeaturedProducts = async (limit = 8) => {
  return Product.find({ isFeatured: true, isActive: true, status: 'approved' })
    .populate('brand', 'name slug logo isCurated')
    .sort({ createdAt: -1 })
    .limit(Math.min(parseNumber(limit) || 8, 50));
};

/** Storefront home page rail: most recently listed products, newest first. */
const getNewArrivals = async (limit = 8) => {
  return Product.find({ isActive: true, status: 'approved' })
    .populate('brand', 'name slug logo isCurated')
    .sort({ createdAt: -1 })
    .limit(Math.min(parseNumber(limit) || 8, 50));
};

module.exports = {
  createProduct,
  getProducts,
  getFacets,
  getProductById,
  getProductBySlug,
  updateProduct,
  deleteProduct,
  getCategories,
  getBrands,
  getFeaturedProducts,
  getNewArrivals
};