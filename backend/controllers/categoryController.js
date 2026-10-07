const CATEGORIES = require('../utils/categoryData');
const Product = require('../models/Product');

// The marketplace's real category taxonomy is the static two-level list in
// utils/categoryData.js — it's what the storefront filters, the seller
// product form, and Product.category/subcategory all actually use. There
// used to also be a flat, DB-backed Category collection with admin
// create/update/delete endpoints, but nothing ever read it (this GET ignored
// it, Product.category never referenced it), so admin edits silently went
// nowhere. Removed rather than left as a control that does nothing.
const getCategories = async (req, res, next) => {
  try {
    res.json({ success: true, data: CATEGORIES });
  } catch (error) {
    next(error);
  }
};

/** Admin view: the real taxonomy plus how many products actually sit in each category/subcategory. */
const getCategorySummary = async (req, res, next) => {
  try {
    const [byCategory, bySubcategory] = await Promise.all([
      Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Product.aggregate([{ $group: { _id: { c: '$category', s: '$subcategory' }, count: { $sum: 1 } } }]),
    ]);
    const catCounts = new Map(byCategory.map((r) => [r._id, r.count]));
    const subCounts = new Map(bySubcategory.map((r) => [`${r._id.c}::${r._id.s}`, r.count]));

    const data = CATEGORIES.map((c) => ({
      category: c.category,
      productCount: catCounts.get(c.category) || 0,
      subcategories: c.subcategories.map((s) => ({
        name: s,
        productCount: subCounts.get(`${c.category}::${s}`) || 0,
      })),
    }));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

module.exports = { getCategories, getCategorySummary };
