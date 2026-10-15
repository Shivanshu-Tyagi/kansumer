const Product = require('../models/Product');
const SellerProfile = require('../models/SellerProfile');
const Brand = require('../models/Brand');
const { blockReason } = require('../utils/brandRequirements');
const ReturnCase = require('../models/ReturnCase');
const SellerOrder = require('../models/SellerOrder');
const returnService = require('./returnService');
const mongoose = require('mongoose');
const { createSlug, parseNumber, escapeRegex, scalar } = require('../utils/helpers');
const { listingProblems, problemsMessage } = require('../utils/listingRules');

const rejectListing = (problems) => {
  const error = new Error(problemsMessage(problems));
  error.status = 400;
  error.errors = problems;
  throw error;
};

// ---- warehouse stock --------------------------------------------------------

const activeLocationsOf = async (sellerId) => {
  const profile = await SellerProfile.findOne({ user: sellerId }, 'pickupLocations').lean();
  return (profile?.pickupLocations || []).filter((l) => l.isActive !== false);
};

const normalizeRows = (rows) =>
  (rows || []).map((r) => ({ locationId: String(r.locationId), variantSku: r.variantSku ? String(r.variantSku).toUpperCase() : null, stock: Number(r.stock) }));

/** Rows must name warehouses that belong to this seller. Returns problems ([] when fine). */
const warehouseProblems = (rows, locations) => {
  if (!rows.length) return [];
  if (!locations.length) return [{ field: 'stockByLocation', message: 'Add a warehouse (pickup location) before assigning stock to one.' }];
  const known = new Set(locations.map((l) => l.locationId));
  return rows.some((r) => !known.has(r.locationId)) ? [{ field: 'stockByLocation', message: 'Choose one of your own active warehouses.' }] : [];
};

/**
 * An edit that only says "stock = N" (the quick stock dialog, API clients written before warehouses)
 * on a product that tracks stock by warehouse: apply it to the one warehouse holding that stock, or
 * refuse if it's spread across several — guessing would silently move units between warehouses.
 * Also keeps rows attached to a variant whose SKU was renamed, and drops rows of removed variants.
 */
const reconcileStockRows = (product, updateData) => {
  const current = product.stockByLocation.map((r) => ({ locationId: r.locationId, variantSku: r.variantSku || null, stock: r.stock }));
  const refuse = (what) => {
    const error = new Error(`${what} is stocked in several warehouses. Set the stock for each warehouse instead.`);
    error.status = 400;
    throw error;
  };
  if (Array.isArray(updateData.variants) && updateData.variants.length) {
    const oldSkuById = new Map((product.variants || []).map((v) => [String(v._id), v.sku]));
    const homeLocation = current[0]?.locationId;
    const next = [];
    for (const v of updateData.variants) {
      const sku = String(v.sku).toUpperCase();
      const oldSku = (v._id && oldSkuById.get(String(v._id))) || sku;
      const rows = current.filter((r) => r.variantSku === oldSku);
      if (rows.length > 1) {
        if (Number(v.stock) !== rows.reduce((n, r) => n + r.stock, 0)) refuse(`Variant ${sku}`);
        rows.forEach((r) => next.push({ ...r, variantSku: sku }));
      } else if (rows.length === 1) {
        next.push({ ...rows[0], variantSku: sku, stock: Number(v.stock) });
      } else if (homeLocation) {
        next.push({ locationId: homeLocation, variantSku: sku, stock: Number(v.stock) }); // a new variant starts in the first warehouse
      }
    }
    return next;
  }
  if (Object.prototype.hasOwnProperty.call(updateData, 'stock') && !(product.variants || []).length) {
    const rows = current.filter((r) => !r.variantSku);
    if (rows.length > 1) {
      if (Number(updateData.stock) === rows.reduce((n, r) => n + r.stock, 0)) return current;
      refuse('This product');
    }
    if (rows.length === 1) return current.map((r) => (r === rows[0] ? { ...r, stock: Number(updateData.stock) } : r));
  }
  return null;
};

/**
 * Resolve which seller + brand a new product belongs to.
 * - Seller callers list under one of their own brands: the `brandId` they name, or
 *   their only brand when they have just one. A seller with several brands must
 *   say which; a sellerId in the body is ignored and a brandId that isn't theirs
 *   is refused, so a seller can never list under a brand they don't own.
 * - Admin callers must name both explicitly (creating on a seller's behalf);
 *   the named brand must actually belong to the named seller.
 * Either way the brand must be verified and active before it can list.
 */
const resolveSellerAndBrand = async (productData, actor) => {
  let sellerId;
  let brand;

  if (actor.userType === 'seller') {
    sellerId = actor.user._id;
    if (productData.brandId) {
      brand = await Brand.findById(productData.brandId).select('+authorisation');
      if (!brand || brand.seller.toString() !== sellerId.toString()) {
        const error = new Error('Choose one of your own brands');
        error.status = 400;
        throw error;
      }
    } else {
      const own = await Brand.find({ seller: sellerId }).select('+authorisation').limit(2);
      if (own.length > 1) {
        const error = new Error('Choose which of your brands this product belongs to');
        error.status = 400;
        throw error;
      }
      brand = own[0];
    }
  } else {
    sellerId = productData.sellerId;
    if (!sellerId || !productData.brandId) {
      const error = new Error('sellerId and brandId are required');
      error.status = 400;
      throw error;
    }
    brand = await Brand.findById(productData.brandId).select('+authorisation');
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
  const blocked = blockReason(brand);
  if (blocked) {
    const error = new Error(blocked);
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

  // The slug is the product's URL. If the seller named one explicitly and it's taken, say so;
  // if we generated it from the title ("Handwoven Cotton Rug" again), quietly make it unique
  // instead of failing with an error about a field the seller never saw.
  let finalSlug = slug || createSlug(title);
  if (slug) {
    if (await Product.findOne({ slug: finalSlug })) throw new Error('Product with this slug already exists');
  } else {
    const base = finalSlug;
    for (let n = 2; await Product.findOne({ slug: finalSlug }); n += 1) finalSlug = `${base}-${n}`;
  }

  // A new listing must be honest before it even reaches the review queue
  const problems = listingProblems(productData, { requireMrp: true, requireImages: true });
  if (problems.length) rejectListing(problems);

  await assertVariantSkusFree(productData.variants);
  const { sellerId, brandId } = await resolveSellerAndBrand(productData, actor);

  // Sellers with warehouses must say where the stock is; the totals are then derived from that
  const locations = await activeLocationsOf(sellerId);
  const stockRows = normalizeRows(productData.stockByLocation);
  const whProblems = warehouseProblems(stockRows, locations);
  if (!whProblems.length && locations.length && !stockRows.length && actor.userType === 'seller') {
    whProblems.push({ field: 'stockByLocation', message: 'Choose the warehouse this product is stored in.' });
  }
  if (whProblems.length) rejectListing(whProblems);
  productData = { ...productData, stockByLocation: stockRows };

  const { sellerId: _ignoredSellerId, brandId: _ignoredBrandId, status: _ignoredStatus, rejectionReason: _r, reviewedAt: _ra, ...rest } = productData;

  // A seller can never list straight to the storefront — their product waits
  // for admin review. Admin-created products are trusted and go live.
  const isSeller = actor.userType === 'seller';

  const product = await Product.create({
    ...rest,
    status: isSeller ? 'pending' : 'approved',
    sku: sku.toUpperCase(),
    slug: finalSlug,
    seller: sellerId,
    brand: brandId
  });

  return product;
};

const EXPORT_PAGE = 100;
const EXPORT_MAX_PAGES = 100; // hard ceiling: 10,000 rows per download

// Pages through getProducts so an export honours exactly the same filters
// (search, category, status, ...) as the list the user is looking at.
const collectProducts = async (query, sellerId, opts) => {
  const all = [];
  for (let page = 1; page <= EXPORT_MAX_PAGES; page += 1) {
    const result = await getProducts({ ...query, isActive: query.isActive ?? 'all', page, limit: EXPORT_PAGE }, sellerId, opts);
    all.push(...result.products);
    if (page >= result.pagination.pages) break;
  }
  return all;
};

const REVIEW_LABEL = { approved: 'Live', pending: 'Awaiting approval', rejected: 'Rejected', blocked: 'Blocked' };

const exportProducts = async (query, sellerId, { isStaff = false } = {}) => {
  const products = await collectProducts(query, sellerId, { isStaff });
  const showSeller = isStaff && !sellerId;
  const headers = [
    'Title', 'SKU', 'Brand', 'Category', 'Subcategory', 'Review status', 'Reason (rejected/blocked)', 'Listing active',
    'Price', 'MRP', 'Cost', 'Stock', 'Low-stock alert at', 'Variants', 'Weight', 'Weight unit',
    ...(sellerId ? ['Returns', 'Open returns', 'Return rate %'] : []),
    ...(showSeller ? ['Seller', 'Seller email'] : []),
    'Created', 'Last updated',
  ];
  const rows = products.map((p) => [
    p.title, p.sku, p.brand?.name, p.category, p.subcategory, REVIEW_LABEL[p.status] || p.status, p.rejectionReason, p.isActive,
    p.price, p.compareAtPrice || '', p.cost || '', p.stock, p.lowStockThreshold, p.variants?.length || 0, p.weight || '', p.weight ? p.weightUnit : '',
    ...(sellerId ? [p.returnStats?.returns ?? 0, p.returnStats?.open ?? 0, p.returnStats?.rate ?? 0] : []),
    ...(showSeller ? [p.seller?.businessName || p.seller?.name, p.seller?.email] : []),
    p.createdAt, p.updatedAt,
  ]);
  return { headers, rows };
};

// One row per sellable unit: each variant, or the product itself when it has none.
const exportInventory = async (query, sellerId) => {
  const filter = {};
  if (sellerId) filter.seller = sellerId;
  if (scalar(query.category)) filter.category = scalar(query.category);
  if (scalar(query.search)) {
    const safe = escapeRegex(scalar(query.search));
    filter.$or = [{ title: { $regex: safe, $options: 'i' } }, { sku: { $regex: safe, $options: 'i' } }];
  }
  const products = await Product.find(filter).sort({ title: 1 }).limit(EXPORT_PAGE * EXPORT_MAX_PAGES).lean();

  const stockState = (stock, threshold) => (stock <= 0 ? 'Out of stock' : stock <= threshold ? 'Low stock' : 'In stock');
  const only = scalar(query.stock); // 'low' | 'out' — same buckets as the Inventory screen
  const headers = ['Product', 'SKU', 'Variant', 'Category', 'Stock', 'Low-stock alert at', 'Stock status', 'Unit price', 'Unit cost', 'Stock value (at price)', 'Stock value (at cost)', 'Review status'];
  const rows = [];
  for (const p of products) {
    const units = p.variants?.length
      ? p.variants.map((v) => ({ sku: v.sku, label: Object.values(v.optionValues || {}).join(' / '), stock: v.stock, price: v.price }))
      : [{ sku: p.sku, label: '', stock: p.stock, price: p.price }];
    for (const u of units) {
      const state = stockState(u.stock, p.lowStockThreshold ?? 10);
      if (only === 'out' && state !== 'Out of stock') continue;
      if (only === 'low' && state === 'In stock') continue;
      rows.push([
        p.title, u.sku, u.label, p.category, u.stock, p.lowStockThreshold ?? 10, state, u.price, p.cost || '',
        u.stock * u.price, p.cost ? u.stock * p.cost : '', REVIEW_LABEL[p.status] || p.status,
      ]);
    }
  }
  return { headers, rows };
};

// A return is filed against a seller sub-order, which can hold several
// products — so "this product's returns" = non-rejected return cases whose
// sub-order contains it. Rate is units in those returns over units sold
// (delivered, or since returned) so a bestseller isn't read as a problem
// just because it has more returns in absolute terms.
const OPEN_RETURN = ['requested', 'approved', 'pickup_scheduled', 'picked_up', 'in_transit', 'received'];

const attachReturnStats = async (products, sellerId) => {
  if (!products.length) return products;
  const seller = new mongoose.Types.ObjectId(String(sellerId));
  const productIds = products.map((p) => p._id);
  const [returned, sold] = await Promise.all([
    ReturnCase.aggregate([
      { $match: { seller, status: { $ne: 'rejected' } } },
      { $lookup: { from: SellerOrder.collection.name, localField: 'sellerOrder', foreignField: '_id', as: 'so' } },
      { $unwind: '$so' },
      { $unwind: '$so.items' },
      { $match: { 'so.items.productId': { $in: productIds } } },
      // one row per (product, return case): a product bought in two variants counts once
      { $group: { _id: { p: '$so.items.productId', c: '$_id' }, units: { $sum: '$so.items.quantity' }, status: { $first: '$status' } } },
      {
        $group: {
          _id: '$_id.p',
          returns: { $sum: 1 },
          units: { $sum: '$units' },
          open: { $sum: { $cond: [{ $in: ['$status', OPEN_RETURN] }, 1, 0] } },
        },
      },
    ]),
    SellerOrder.aggregate([
      { $match: { seller, status: { $in: ['delivered', 'returned'] } } },
      { $unwind: '$items' },
      { $match: { 'items.productId': { $in: productIds } } },
      { $group: { _id: '$items.productId', units: { $sum: '$items.quantity' } } },
    ]),
  ]);
  const retBy = new Map(returned.map((r) => [String(r._id), r]));
  const soldBy = new Map(sold.map((r) => [String(r._id), r.units]));
  return products.map((p) => {
    const r = retBy.get(String(p._id));
    const unitsSold = soldBy.get(String(p._id)) || 0;
    return {
      ...p.toJSON(),
      returnStats: {
        returns: r ? r.returns : 0,
        open: r ? r.open : 0,
        unitsReturned: r ? r.units : 0,
        unitsSold,
        rate: r && unitsSold > 0 ? Math.min(100, Math.round((r.units / unitsSold) * 1000) / 10) : 0,
      },
    };
  });
};

const MODERATION_STATUSES = ['pending', 'approved', 'rejected', 'blocked'];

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

  // Stock buckets for the Inventory screen — same definitions as its stat tiles
  // and the inventory export: out = nothing left, low = at/below the restock level.
  // Inventory screen: only products held in this warehouse
  if (scalar(query.warehouse)) filter['stockByLocation.locationId'] = String(scalar(query.warehouse));
  if (scalar(query.stock) === 'out') {
    filter.stock = { $lte: 0 };
  } else if (scalar(query.stock) === 'low') {
    filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 10] }] }] };
  }

  // Review-state filter (the approval tabs) — only meaningful for the owning
  // seller and admin; the public query is already pinned to 'approved' above.
  if ((sellerId || isStaff) && MODERATION_STATUSES.includes(scalar(query.status))) {
    filter.status = scalar(query.status);
  }

  if (query.isActive !== undefined) {
    if (query.isActive !== 'all') {
      filter.isActive = query.isActive === 'true';
    }
  } else if (!sellerId) {
    filter.isActive = true;
  }

  const SORTABLE = new Set(['createdAt', 'updatedAt', 'price', 'title', 'stock', 'rating', 'status', 'lowStockThreshold']);
  const sortField = SORTABLE.has(sortBy) ? sortBy : 'createdAt';
  const pageNum = Math.max(1, parseNumber(page) || 1);
  const limitNum = Math.min(100, Math.max(1, parseNumber(limit) || 20));

  const total = await Product.countDocuments(filter);
  const finder = Product.find(filter)
    .populate('brand', 'name slug logo verificationStatus isCurated curationNote');
  // The admin review queue shows who submitted each product
  if (isStaff && !sellerId) finder.populate('seller', 'name businessName email');
  let products;
  if (isStaff && !sellerId && scalar(sortBy) === 'seller') {
    // The seller's name lives on another collection, so order the matching ids by it here, then load just this page
    const all = await Product.find(filter).select('_id seller').populate('seller', 'name businessName').lean();
    const nameOf = (p) => String(p.seller?.businessName || p.seller?.name || '').toLowerCase();
    const dir = sortOrder === 'asc' ? 1 : -1;
    const ids = all.sort((x, y) => (nameOf(x) < nameOf(y) ? -1 : nameOf(x) > nameOf(y) ? 1 : 0) * dir || String(y._id).localeCompare(String(x._id)))
      .slice((pageNum - 1) * limitNum, pageNum * limitNum)
      .map((p) => String(p._id));
    const docs = await finder.where({ _id: { $in: ids } });
    products = docs.sort((x, y) => ids.indexOf(String(x._id)) - ids.indexOf(String(y._id)));
  } else {
    products = await finder
      // _id as a tie-breaker keeps page boundaries stable between refetches
      .sort({ [sortField]: sortOrder === 'asc' ? 1 : -1, _id: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);
  }

  return {
    // The seller's own catalogue also carries per-product return figures
    products: sellerId ? await attachReturnStats(products, sellerId) : products,
    pagination: {
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      limit: limitNum
    }
  };
};

/** Product counts per review state — for the admin queue (all products) or one seller's catalogue. */
const getModerationCounts = async (sellerId = null) => {
  const rows = await Product.aggregate([
    ...(sellerId ? [{ $match: { seller: new mongoose.Types.ObjectId(String(sellerId)) } }] : []),
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);
  const counts = { pending: 0, approved: 0, rejected: 0, blocked: 0 };
  rows.forEach((r) => { if (r._id in counts) counts[r._id] = r.count; });
  counts.total = counts.pending + counts.approved + counts.rejected + counts.blocked;
  return counts;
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
  // The product's own return window; sellers' agreement default only for products listed before per-product windows existed
  const sla = sellerId ? (await SellerProfile.findOne({ user: sellerId }, 'agreement.sla').lean())?.agreement?.sla : null;
  plain.returnWindowDays = plain.returnWindowDays ?? (sellerId ? sla?.returnWindowDays ?? (await returnService.returnWindowDaysFor(sellerId)) : null);
  plain.dispatchTimeDays = plain.dispatchTimeDays ?? sla?.dispatchTimeDays ?? 2;
  // Only offered when the seller turned it on; the platform's own free-shipping rule is separate
  plain.sellerFreeDeliveryAbove = sla?.freeDelivery?.enabled && sla.freeDelivery.minOrderAmount > 0 ? sla.freeDelivery.minOrderAmount : null;
  return plain;
};

// A product that isn't approved is only visible to its owning seller and to
// admins — everyone else gets the same 404 as a product that doesn't exist.
const canViewUnapproved = (product, viewer) => {
  if (!viewer || !viewer.user) return false;
  if (['admin', 'superadmin'].includes(viewer.userType)) return true;
  const ownerId = product.seller && product.seller._id ? product.seller._id : product.seller;
  return viewer.userType === 'seller' && String(ownerId) === String(viewer.user._id);
};

const assertVisible = (product, viewer) => {
  if (!product || (product.status !== 'approved' && !canViewUnapproved(product, viewer))) {
    const error = new Error('Product not found');
    error.status = 404;
    throw error;
  }
};

const getProductById = async (id, viewer = null) => {
  const product = await Product.findById(id)
    .populate('seller', 'name businessName email')
    .populate('brand', 'name slug logo verificationStatus isCurated curationNote');
  assertVisible(product, viewer);
  return withReturnWindow(product);
};

const getProductBySlug = async (slug, viewer = null) => {
  const product = await Product.findOne({ slug }).populate('brand', 'name slug logo verificationStatus isCurated curationNote');
  assertVisible(product, viewer);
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

  // Warehouse stock: an explicit per-warehouse list wins; a plain "stock = N" is mapped onto it
  if (Object.prototype.hasOwnProperty.call(updateData, 'stockByLocation')) {
    updateData.stockByLocation = normalizeRows(updateData.stockByLocation);
    const wp = warehouseProblems(updateData.stockByLocation, await activeLocationsOf(product.seller));
    if (wp.length) rejectListing(wp);
  } else if ((product.stockByLocation || []).length) {
    const rows = reconcileStockRows(product, updateData);
    if (rows) updateData.stockByLocation = rows;
  }

  // Re-check only what this edit actually touches: pausing a listing or fixing
  // stock must never fail because an old product predates these rules.
  const has = (k) => Object.prototype.hasOwnProperty.call(updateData, k);
  const storedVariantPrice = new Map((product.variants || []).map((v) => [String(v._id), v.price]));
  const variantPricesChanged = has('variants') && (updateData.variants || []).some((v) => !v._id || storedVariantPrice.get(String(v._id)) !== Number(v.price));
  const priceChanged = (has('price') && Number(updateData.price) !== product.price) || variantPricesChanged;
  const mrpTouched = has('compareAtPrice');
  const textTouched = has('title') || has('shortDescription') || has('longDescription');
  const effectiveVariants = has('variants') ? updateData.variants : product.variants;
  const problems = listingProblems(
    {
      title: updateData.title,
      shortDescription: updateData.shortDescription,
      longDescription: updateData.longDescription,
      price: has('price') ? updateData.price : product.price,
      compareAtPrice: mrpTouched ? updateData.compareAtPrice : product.compareAtPrice,
      variants: effectiveVariants && effectiveVariants.length ? effectiveVariants.map((v) => ({ price: v.price })) : [],
      images: has('images') ? updateData.images : product.images,
    },
    {
      requireMrp: priceChanged || mrpTouched,
      requireImages: has('images'),
      check: { text: textTouched, pricing: priceChanged || mrpTouched, images: has('images') },
    }
  );
  if (problems.length) rejectListing(problems);

  // A seller can move a product to another of their own verified brands; the brand
  // is otherwise fixed. Moving a live product sends it back to admin review.
  const newBrandId = updateData.brandId;
  let movedBrand = false;
  if (newBrandId && String(newBrandId) !== String(product.brand)) {
    const target = await Brand.findById(newBrandId).select('+authorisation');
    if (!target || target.seller.toString() !== product.seller.toString()) {
      const error = new Error('Choose one of your own brands');
      error.status = 400;
      throw error;
    }
    const targetBlocked = blockReason(target);
    if (targetBlocked) {
      const error = new Error(targetBlocked);
      error.status = 400;
      throw error;
    }
    product.brand = target._id;
    movedBrand = true;
  }
  // The seller and the request's own brand fields can never be changed through an update payload
  delete updateData.seller;
  delete updateData.brand;
  delete updateData.sellerId;
  delete updateData.brandId;
  delete updateData._id;

  Object.assign(product, updateData);

  // Fixing a rejected product is a resubmission: it goes back into the admin
  // queue. (Blocked products stay blocked — only an admin lifts a block.)
  if (movedBrand && user && user.role === 'seller' && product.status === 'approved') {
    product.status = 'pending';
    product.reviewedAt = undefined;
  }
  if (user && user.role === 'seller' && product.status === 'rejected') {
    product.status = 'pending';
    product.rejectionReason = undefined;
  }

  await product.save();
  return product;
};

/**
 * Admin moderation decision. Reject and block both require a reason the
 * owning seller will see; approving (or sending back to pending) clears it.
 */
const setModerationStatus = async (id, status, reason) => {
  const product = await Product.findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.status = 404;
    throw error;
  }
  const needsReason = status === 'rejected' || status === 'blocked';
  product.status = status;
  product.rejectionReason = needsReason ? reason : undefined;
  product.reviewedAt = status === 'pending' ? undefined : new Date();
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
  getModerationCounts,
  exportProducts,
  exportInventory,
  getFacets,
  getProductById,
  getProductBySlug,
  updateProduct,
  setModerationStatus,
  deleteProduct,
  getCategories,
  getBrands,
  getFeaturedProducts,
  getNewArrivals
};