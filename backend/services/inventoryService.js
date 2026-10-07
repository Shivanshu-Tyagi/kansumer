const Product = require('../models/Product');

/**
 * The only place stock is claimed or returned. A product either has no
 * variants (its own `stock`) or is variant-based (each variant has `stock`,
 * and the product-level `stock` is kept equal to their sum). Both paths use a
 * single atomic update guarded on the available quantity, so two concurrent
 * checkouts can never both take the last unit.
 */

const variantLabel = (variant) => (variant ? [...variant.optionValues.values()].join(' / ') : '');

/** True when this product is sold per-variant. */
const hasVariants = (product) => Array.isArray(product.variants) && product.variants.length > 0;

/**
 * What a customer is actually buying: a plain product, or one specific
 * variant of it. Throws a customer-safe message if a variant product is
 * addressed without (or with an unknown) variant.
 */
const resolveSellable = (product, variantId) => {
  if (!hasVariants(product)) {
    if (variantId) throw new Error('This product has no variants');
    return { variant: null, price: product.price, stock: product.stock, sku: product.sku, label: '' };
  }
  if (!variantId) throw new Error('Please choose an option (e.g. size) first');
  const variant = product.variants.id(variantId);
  if (!variant) throw new Error('That option is no longer available');
  return { variant, price: variant.price, stock: variant.stock, sku: variant.sku, label: variantLabel(variant) };
};

/**
 * Atomically takes `quantity` units. Returns the PRE-update product document
 * (so callers can spot a low-stock crossing), or null if there wasn't enough.
 */
const claimStock = ({ productId, variantId, quantity, session }) => {
  const base = { _id: productId, isActive: true, status: 'approved' };
  if (variantId) {
    return Product.findOneAndUpdate(
      { ...base, variants: { $elemMatch: { _id: variantId, stock: { $gte: quantity } } } },
      { $inc: { 'variants.$.stock': -quantity, stock: -quantity } },
      { session },
    );
  }
  return Product.findOneAndUpdate(
    { ...base, 'variants.0': { $exists: false }, stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { session },
  );
};

/** Puts units back (cancel / failed return inspection / refund). */
const restock = ({ productId, variantId, quantity }) => {
  if (variantId) {
    return Product.updateOne(
      { _id: productId, 'variants._id': variantId },
      { $inc: { 'variants.$.stock': quantity, stock: quantity } },
    );
  }
  return Product.updateOne({ _id: productId }, { $inc: { stock: quantity } });
};

/** Restock every line of an order item list (works for Order and SellerOrder items). */
const restockItems = async (items) => {
  for (const item of items) {
    await restock({ productId: item.productId, variantId: item.variantId, quantity: item.quantity });
  }
};

module.exports = { variantLabel, hasVariants, resolveSellable, claimStock, restock, restockItems };
