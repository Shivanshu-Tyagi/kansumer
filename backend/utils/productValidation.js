const Joi = require('joi');

// Variants (size / colour ...): up to 3 options, up to 100 variants. Existing
// variants keep their `_id` on update so carts and past orders stay valid.
const optionsSchema = Joi.array().items(
  Joi.object({
    name: Joi.string().trim().max(30).required(),
    values: Joi.array().items(Joi.string().trim().max(40)).min(1).max(30).required()
  })
).max(3);

const variantsSchema = Joi.array().items(
  Joi.object({
    _id: Joi.string().hex().length(24),
    sku: Joi.string().trim().uppercase().max(60).required(),
    optionValues: Joi.object().pattern(Joi.string(), Joi.string().max(40)).required(),
    price: Joi.number().min(0).required(),
    stock: Joi.number().integer().min(0).required()
  })
).max(100);

const productSchema = Joi.object({
  title: Joi.string().required().min(2).max(200),
  // Sellers get their brand from their own verified Brand profile (never client-supplied).
  // Admins acting on behalf of a seller must pass both explicitly.
  sellerId: Joi.string().hex().length(24),
  brandId: Joi.string().hex().length(24),
  shortDescription: Joi.string().required().max(500),
  longDescription: Joi.string().required(),
  category: Joi.string().required(),
  subcategory: Joi.string().allow('', null),
  sku: Joi.string().required().uppercase(),
  price: Joi.number().required().min(0),
  compareAtPrice: Joi.number().min(0).default(0),
  cost: Joi.number().min(0).default(0),
  stock: Joi.number().integer().min(0).default(0),
  lowStockThreshold: Joi.number().integer().min(0).default(10),
  weight: Joi.number().min(0).default(0),
  weightUnit: Joi.string().valid('kg', 'g', 'lb', 'oz').default('kg'),
  images: Joi.array().items(Joi.string()).default([]),
  metaTitle: Joi.string().max(70).allow('', null),
  metaDescription: Joi.string().max(160).allow('', null),
  slug: Joi.string().lowercase(),
  options: optionsSchema,
  variants: variantsSchema
});

const updateProductSchema = Joi.object({
  title: Joi.string().min(2).max(200),
  shortDescription: Joi.string().max(500),
  longDescription: Joi.string(),
  category: Joi.string(),
  subcategory: Joi.string().allow('', null),
  sku: Joi.string().uppercase(),
  price: Joi.number().min(0),
  compareAtPrice: Joi.number().min(0),
  cost: Joi.number().min(0),
  stock: Joi.number().integer().min(0),
  lowStockThreshold: Joi.number().integer().min(0),
  weight: Joi.number().min(0),
  weightUnit: Joi.string().valid('kg', 'g', 'lb', 'oz'),
  metaTitle: Joi.string().max(70).allow('', null),
  metaDescription: Joi.string().max(160).allow('', null),
  slug: Joi.string().lowercase(),
  isActive: Joi.boolean(),
  isFeatured: Joi.boolean(),
  isEditorsPick: Joi.boolean(),
  editorsNote: Joi.string().max(500).allow('', null),
  images: Joi.array().items(Joi.string()),
  options: optionsSchema,
  variants: variantsSchema
});

module.exports = {
  productSchema,
  updateProductSchema
};