const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Product title is required'],
    trim: true
  },
  brand: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Brand',
    required: [true, 'Brand is required'],
  },
  shortDescription: {
    type: String,
    required: [true, 'Short description is required'],
    maxlength: 500
  },
  longDescription: {
    type: String,
    required: [true, 'Long description is required']
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    trim: true
  },
  subcategory: {
    type: String,
    trim: true
  },
  sku: {
    type: String,
    required: [true, 'SKU is required'],
    unique: true,
    uppercase: true,
    trim: true
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: 0
  },
  compareAtPrice: {
    type: Number,
    default: 0
  },
  cost: {
    type: Number,
    default: 0
  },
  stock: {
    type: Number,
    default: 0,
    min: 0
  },
  // Seller-configurable per product. Crossing below this on an order
  // (checked in orderService.createOrder) fires one 'low_stock' email — not
  // a stored flag, so it naturally re-arms the moment stock goes back above
  // threshold via any restock/cancel/return, with no extra bookkeeping.
  lowStockThreshold: {
    type: Number,
    default: 10,
    min: 0
  },
  weight: {
    type: Number,
    default: 0
  },
  weightUnit: {
    type: String,
    enum: ['kg', 'g', 'lb', 'oz'],
    default: 'kg'
  },
  metaTitle: {
    type: String,
    maxlength: 70
  },
  metaDescription: {
    type: String,
    maxlength: 160
  },
  slug: {
    type: String,
    required: [true, 'URL slug is required'],
    unique: true,
    lowercase: true,
    trim: true
  },
  images: [{
    type: String
  }],
  // Optional variants (size / colour / ...). A product WITHOUT variants works
  // exactly as before (its own price + stock). WITH variants, each variant is
  // the sellable unit: it carries its own sku/price/stock, and the top-level
  // `price` (lowest variant price) and `stock` (sum of variant stocks) are
  // denormalized by the pre-validate hook below so listing, sorting, search,
  // wishlist and the low-stock report keep working unchanged. Stock is only
  // ever changed through services/inventoryService.js, which moves the
  // variant's stock and the product total together in one atomic update.
  options: {
    type: [{ _id: false, name: { type: String, required: true, trim: true, maxlength: 30 }, values: [{ type: String, trim: true, maxlength: 40 }] }],
    default: []
  },
  variants: {
    type: [{
      sku: { type: String, required: true, uppercase: true, trim: true },
      optionValues: { type: Map, of: String, required: true },
      price: { type: Number, required: true, min: 0 },
      stock: { type: Number, required: true, min: 0, default: 0 }
    }],
    default: []
  },
  // Where the stock physically is: one row per (warehouse, variant). `locationId` is one of the
  // seller's SellerProfile.pickupLocations. When rows exist they are the source of truth and the
  // pre-validate hook below derives every stock total from them (variant.stock and `stock`), so the
  // storefront keeps reading the totals unchanged. `variantSku` is null for a product without
  // variants. A product with no rows is a legacy one: totals only, no warehouse tracking.
  stockByLocation: {
    type: [{
      _id: false,
      locationId: { type: String, required: true, trim: true },
      variantSku: { type: String, uppercase: true, trim: true, default: null },
      stock: { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: 'Stock must be a whole number' } }
    }],
    default: []
  },
  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    // Seller-created products start 'pending' and only reach the storefront once
    // an admin approves them. 'rejected' = failed review (seller may fix and
    // resubmit, which sets it back to 'pending'); 'blocked' = admin took it
    // down (e.g. policy violation) and only an admin can lift it.
    type: String,
    enum: ['pending', 'approved', 'rejected', 'blocked'],
    default: 'pending'
  },
  // Why an admin rejected/blocked this product — shown to the owning seller
  rejectionReason: {
    type: String,
    trim: true,
    maxlength: 500
  },
  // When an admin last made an approve/reject/block decision
  reviewedAt: {
    type: Date
  },
  // Product-wise service levels, chosen by the seller when listing. Both are
  // optional at the model level so legacy products keep working: an order falls
  // back to the seller's agreement defaults when a product has none.
  //  dispatchTimeDays — how fast this product ships (sets the order's ship-by deadline)
  //  returnWindowDays — days after delivery it can be returned (0 = not returnable)
  dispatchTimeDays: {
    type: Number,
    min: 0,
    max: 30
  },
  returnWindowDays: {
    type: Number,
    min: 0,
    max: 90
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  // Admin-only editorial flag (see productService.updateProduct, which
  // strips these two fields from any seller-submitted update) — shown as a
  // "Why We Like It" note on the product page only when both are set.
  isEditorsPick: {
    type: Boolean,
    default: false
  },
  editorsNote: {
    type: String,
    trim: true,
    maxlength: 500
  },
  // Recomputed from approved Reviews only — see services/reviewService.js
  // recomputeProductRating. A product with no approved reviews stays at 0/0
  // rather than showing a fake placeholder rating.
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewCount: {
    type: Number,
    default: 0,
    min: 0
  }
}, {
  timestamps: true
});

productSchema.index({ title: 'text', shortDescription: 'text', longDescription: 'text' });
productSchema.index({ category: 1, subcategory: 1 });
productSchema.index({ price: 1 });
// A seller's own product list (productService.getProducts with sellerId) and
// reviewService.getForSeller both filter on seller alone, then sort newest-first.
productSchema.index({ seller: 1, createdAt: -1 });
// The public storefront's default listing/featured filters — isActive+status
// narrows first, then results are sorted/paginated by createdAt.
productSchema.index({ isActive: 1, status: 1, createdAt: -1 });
productSchema.index({ 'variants.sku': 1 }, { sparse: true });

// Keep the denormalized top-level price/stock in step with the variants, and
// reject variant sets that don't line up with the declared options.
productSchema.pre('validate', function (next) {
  const rows = this.stockByLocation || [];
  const hasVariants = this.variants && this.variants.length > 0;
  if (rows.length) {
    const keys = new Set();
    for (const r of rows) {
      const key = `${r.locationId}||${r.variantSku || ''}`;
      if (keys.has(key)) return next(new Error('Each warehouse can only be listed once per product or variant'));
      keys.add(key);
    }
    if (!hasVariants) {
      if (rows.some((r) => r.variantSku)) return next(new Error('Warehouse stock refers to a variant this product does not have'));
      this.stock = rows.reduce((sum, r) => sum + r.stock, 0);
    } else {
      const skus = new Set(this.variants.map((v) => v.sku));
      if (rows.some((r) => !skus.has(r.variantSku))) return next(new Error('Warehouse stock refers to a variant this product does not have'));
      for (const v of this.variants) v.stock = rows.filter((r) => r.variantSku === v.sku).reduce((sum, r) => sum + r.stock, 0);
    }
  }
  if (!hasVariants) {
    this.options = [];
    return next();
  }
  if (!this.options.length || this.options.length > 3) {
    return next(new Error('A product with variants needs 1 to 3 options (e.g. Size, Colour)'));
  }
  if (this.variants.length > 100) return next(new Error('A product can have at most 100 variants'));
  const seen = new Set();
  for (const variant of this.variants) {
    const parts = [];
    for (const option of this.options) {
      const value = variant.optionValues.get(option.name);
      if (!value || !option.values.includes(value)) {
        return next(new Error(`Variant ${variant.sku} needs a valid "${option.name}" value`));
      }
      parts.push(value);
    }
    const key = parts.join('||');
    if (seen.has(key)) return next(new Error(`Duplicate variant: ${parts.join(' / ')}`));
    seen.add(key);
  }
  const skus = this.variants.map((v) => v.sku);
  if (new Set(skus).size !== skus.length) return next(new Error('Variant SKUs must be unique within a product'));
  this.price = Math.min(...this.variants.map((v) => v.price));
  this.stock = this.variants.reduce((sum, v) => sum + v.stock, 0);
  next();
});

module.exports = mongoose.model('Product', productSchema);