const Collection = require('../models/Collection');
const Product = require('../models/Product');
const Brand = require('../models/Brand');
const productService = require('./productService');
const { createSlug } = require('../utils/helpers');

/** Resolves a rule-based collection's actual members at read time, by
 * delegating to the same filter-building logic the real catalog already
 * uses (productService.getProducts) rather than re-implementing it — a
 * rule collection can never drift from what those filters mean elsewhere. */
const resolveRuleMembers = async (collection) => {
  const { rule = {}, entityType } = collection;
  const limit = rule.limit || 8;

  if (entityType === 'brand') {
    const filter = { verificationStatus: 'verified', isActive: true };
    if (rule.category) filter.category = rule.category;
    if (rule.isCurated !== undefined) filter.isCurated = rule.isCurated;
    const sort = rule.sort === 'newest' ? { createdAt: -1 } : { name: 1 };
    return Brand.find(filter).sort(sort).limit(limit);
  }

  const query = { limit, page: 1 };
  if (rule.category) query.category = rule.category;
  if (rule.isFeatured !== undefined) query.isFeatured = String(rule.isFeatured);
  if (rule.editorsPick !== undefined) query.isEditorsPick = String(rule.editorsPick);
  if (rule.sort === 'newest') {
    query.sortBy = 'createdAt';
    query.sortOrder = 'desc';
  }
  const { products } = await productService.getProducts(query);
  return products;
};

/** Manual membership is stored directly as ids — populate with the same
 * public-facing fields the rest of the storefront already selects. */
const resolveManualMembers = async (collection) => {
  if (collection.entityType === 'brand') {
    return Brand.find({
      _id: { $in: collection.brands },
      verificationStatus: 'verified',
      isActive: true,
    }).sort({ name: 1 });
  }
  return Product.find({
    _id: { $in: collection.products },
    isActive: true,
    status: 'approved',
  }).populate('brand', 'name slug logo isCurated');
};

const withMembers = async (collection) => {
  const plain = collection.toObject ? collection.toObject() : collection;
  plain.items = collection.type === 'rule'
    ? await resolveRuleMembers(collection)
    : await resolveManualMembers(collection);
  return plain;
};

/** Public homepage feed: active collections, respecting the optional
 * start/end date window, in admin-configured order, each resolved to its
 * real members. */
const getActiveCollections = async () => {
  const now = new Date();
  const collections = await Collection.find({
    isActive: true,
    $and: [
      { $or: [{ startDate: { $exists: false } }, { startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: now } }] },
    ],
  }).sort({ displayOrder: 1 });

  return Promise.all(collections.map(withMembers));
};

/** Admin: every collection regardless of status, unresolved (list view). */
const getAllCollections = async () => {
  return Collection.find({}).sort({ displayOrder: 1, createdAt: -1 });
};

const getCollection = async (idOrSlug, { resolve = false } = {}) => {
  const isId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
  const collection = await Collection.findOne(isId ? { _id: idOrSlug } : { slug: idOrSlug });
  if (!collection) return null;
  return resolve ? withMembers(collection) : collection;
};

const createCollection = async (data) => {
  const slug = data.slug ? createSlug(data.slug) : createSlug(data.name);
  return Collection.create({ ...data, slug });
};

const updateCollection = async (id, data) => {
  const collection = await Collection.findById(id);
  if (!collection) return null;

  const fields = [
    'name', 'description', 'image', 'entityType', 'type', 'products', 'brands',
    'rule', 'displayOrder', 'isActive', 'startDate', 'endDate',
  ];
  fields.forEach((field) => {
    if (data[field] !== undefined) collection[field] = data[field];
  });
  if (data.name && !data.slug) collection.slug = createSlug(data.name);
  if (data.slug) collection.slug = createSlug(data.slug);

  await collection.save();
  return collection;
};

const deleteCollection = async (id) => {
  return Collection.findByIdAndDelete(id);
};

/** Bulk reorder from a drag-reordered admin list — takes the new top-to-
 * bottom id order and stamps sequential displayOrder values. */
const reorderCollections = async (orderedIds) => {
  await Promise.all(
    orderedIds.map((id, index) => Collection.findByIdAndUpdate(id, { displayOrder: index })),
  );
  return getAllCollections();
};

module.exports = {
  getActiveCollections,
  getAllCollections,
  getCollection,
  createCollection,
  updateCollection,
  deleteCollection,
  reorderCollections,
};
