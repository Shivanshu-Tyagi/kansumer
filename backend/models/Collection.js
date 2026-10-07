const mongoose = require('mongoose');

/**
 * Collection
 * Admin-managed homepage sections — replaces what used to be hardcoded JSX
 * rails ("Featured brands", "Featured picks", "New arrivals") with real,
 * reorderable, toggleable data. Deliberately minimal: `rule` is a flat set
 * of known filters, not a general query builder or page-builder.
 *
 * entityType decides what `products`/`brands` membership and `rule` mean —
 * a rule collection resolves to either products or brands, never a mix, so
 * the homepage always knows which card layout to render.
 */

const ENTITY_TYPES = ['product', 'brand'];
const COLLECTION_TYPES = ['manual', 'rule'];

const ruleSchema = new mongoose.Schema(
  {
    category: { type: String, trim: true },
    // Product-only rule fields
    isFeatured: { type: Boolean },
    editorsPick: { type: Boolean }, // resolves once Product.isEditorsPick exists (Phase C)
    // Brand-only rule field
    isCurated: { type: Boolean },
    // Applies to either entity type
    sort: { type: String, enum: ['newest'] },
    limit: { type: Number, default: 8, min: 1, max: 24 },
  },
  { _id: false },
);

const collectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    image: { type: String, trim: true },
    entityType: { type: String, enum: ENTITY_TYPES, default: 'product', required: true },
    type: { type: String, enum: COLLECTION_TYPES, default: 'manual', required: true },
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    brands: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Brand' }],
    rule: { type: ruleSchema, default: () => ({}) },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    startDate: { type: Date },
    endDate: { type: Date },
  },
  { timestamps: true },
);

collectionSchema.index({ isActive: 1, displayOrder: 1 });

collectionSchema.statics.ENTITY_TYPES = ENTITY_TYPES;
collectionSchema.statics.COLLECTION_TYPES = COLLECTION_TYPES;

module.exports = mongoose.model('Collection', collectionSchema);
