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

const skuOf = (product, variantId) => (variantId ? product.variants.id(variantId)?.sku || null : null);
const rowsFor = (product, sku) => (product.stockByLocation || []).filter((r) => (r.variantSku || null) === (sku || null));

/** The product-level (and variant-level) totals the storefront reads. */
const claimTotal = ({ productId, variantId, quantity, session }) => {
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

/**
 * Atomically takes `quantity` units. Returns `{ before, allocations }` — `before` is the PRE-update
 * product document (so callers can spot a low-stock crossing) and `allocations` says which
 * warehouses the units came from — or null if there wasn't enough.
 *
 * Units come from `preferLocationId` first (the warehouse the order will ship from), then from
 * whichever other warehouse holds the most. Call it inside a transaction: the totals and the
 * warehouse rows are separate writes that must stand or fall together.
 */
const claimStock = async ({ productId, variantId, quantity, session, preferLocationId }) => {
  const before = await claimTotal({ productId, variantId, quantity, session });
  if (!before) return null;

  const sku = skuOf(before, variantId);
  const rows = rowsFor(before, sku);
  if (!rows.length) return { before, allocations: [] }; // legacy product: totals only

  const ordered = [...rows].sort((a, b) => (b.locationId === preferLocationId) - (a.locationId === preferLocationId) || b.stock - a.stock);
  const allocations = [];
  let remaining = quantity;
  for (const row of ordered) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, row.stock);
    if (take <= 0) continue;
    const res = await Product.updateOne(
      { _id: productId, stockByLocation: { $elemMatch: { locationId: row.locationId, variantSku: sku, stock: { $gte: take } } } },
      { $inc: { 'stockByLocation.$.stock': -take } },
      { session },
    );
    if (res.modifiedCount !== 1) throw new Error(`${before.title}: stock changed while ordering, please try again`);
    allocations.push({ locationId: row.locationId, quantity: take });
    remaining -= take;
  }
  if (remaining > 0) throw new Error(`${before.title}: warehouse stock is out of step with the total, please contact support`);
  return { before, allocations };
};

/**
 * Puts units back (cancel / failed return inspection / refund). `allocations` returns them to the
 * warehouses they came from; without them (an order from before warehouse tracking) they go to the
 * product's first warehouse so the totals and the warehouse rows stay equal.
 */
const restock = async ({ productId, variantId, quantity, allocations }) => {
  if (variantId) {
    await Product.updateOne({ _id: productId, 'variants._id': variantId }, { $inc: { 'variants.$.stock': quantity, stock: quantity } });
  } else {
    await Product.updateOne({ _id: productId }, { $inc: { stock: quantity } });
  }

  const product = await Product.findById(productId).select('variants stockByLocation');
  if (!product || !(product.stockByLocation || []).length) return;
  const sku = skuOf(product, variantId);
  const rows = rowsFor(product, sku);
  let back = allocations && allocations.length ? allocations : [{ locationId: rows[0]?.locationId, quantity }];
  for (const part of back) {
    let target = rows.find((r) => r.locationId === part.locationId) || rows[0]; // warehouse since removed → first one
    if (!target) {
      if (!part.locationId) continue;
      // the variant has no row at all anymore: start one at the allocation's own warehouse
      await Product.updateOne({ _id: productId }, { $push: { stockByLocation: { locationId: part.locationId, variantSku: sku, stock: part.quantity } } });
      continue;
    }
    await Product.updateOne(
      { _id: productId, stockByLocation: { $elemMatch: { locationId: target.locationId, variantSku: sku } } },
      { $inc: { 'stockByLocation.$.stock': part.quantity } },
    );
  }
};

/** Restock every line of an order item list (works for Order and SellerOrder items). */
const restockItems = async (items) => {
  for (const item of items) {
    await restock({ productId: item.productId, variantId: item.variantId, quantity: item.quantity, allocations: item.allocations });
  }
};

/**
 * Which of a seller's warehouses should an order ship from? The first one (default warehouse
 * first) that can supply every line on its own; if none can, the default, and the units are then
 * taken from several (see claimStock). `lines` are { product, variantId, quantity }.
 */
const pickFulfilmentLocation = (locations, lines) => {
  if (!locations.length) return null;
  const needs = new Map();
  for (const l of lines) {
    const sku = skuOf(l.product, l.variantId);
    const key = `${l.product._id}||${sku || ''}`;
    needs.set(key, { product: l.product, sku, quantity: (needs.get(key)?.quantity || 0) + l.quantity });
  }
  const ordered = [...locations].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));
  const covers = (loc) =>
    [...needs.values()].every(({ product, sku, quantity }) => {
      const rows = rowsFor(product, sku);
      if (!rows.length) return true; // legacy product: anywhere
      return (rows.find((r) => r.locationId === loc.locationId)?.stock || 0) >= quantity;
    });
  return (ordered.find(covers) || ordered[0]).locationId;
};

module.exports = { variantLabel, hasVariants, resolveSellable, claimStock, restock, restockItems, pickFulfilmentLocation, rowsFor, skuOf };
