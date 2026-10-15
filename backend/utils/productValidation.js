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

const stockByLocationSchema = Joi.array().items(
  Joi.object({
    locationId: Joi.string().trim().max(60).required(),
    variantSku: Joi.string().trim().uppercase().max(60).allow(null, ''),
    stock: Joi.number().integer().min(0).required()
  })
).max(500);

const productSchema = Joi.object({
  title: Joi.string().required().min(2).max(200),
  // Sellers pick one of their own verified brands (brandId; optional when they have just one).
  // Admins acting on behalf of a seller must pass both sellerId and brandId.
  sellerId: Joi.string().hex().length(24),
  brandId: Joi.string().hex().length(24),
  shortDescription: Joi.string().required().max(500),
  longDescription: Joi.string().required(),
  category: Joi.string().required(),
  subcategory: Joi.string().allow('', null),
  sku: Joi.string().required().uppercase(),
  price: Joi.number().required().greater(0).messages({ 'number.greater': 'Price must be greater than ₹0' }),
  // Required, and checked against the price in utils/listingRules.js
  compareAtPrice: Joi.number().required().greater(0).messages({ 'any.required': 'MRP is required', 'number.base': 'MRP is required', 'number.greater': 'MRP must be greater than ₹0' }),
  cost: Joi.number().min(0).default(0),
  stock: Joi.number().integer().min(0).default(0),
  lowStockThreshold: Joi.number().integer().min(0).default(10),
  weight: Joi.number().min(0).default(0),
  weightUnit: Joi.string().valid('kg', 'g', 'lb', 'oz').default('kg'),
  // Service levels are asked for explicitly when a product is listed
  dispatchTimeDays: Joi.number().integer().min(0).max(30).required().messages({ 'any.required': 'Dispatch time is required', 'number.base': 'Dispatch time is required', 'number.max': 'Dispatch time can be at most 30 days' }),
  returnWindowDays: Joi.number().integer().min(0).max(90).required().messages({ 'any.required': 'Return window is required (0 if the product can’t be returned)', 'number.base': 'Return window is required (0 if the product can’t be returned)', 'number.max': 'Return window can be at most 90 days' }),
  images: Joi.array().items(Joi.string()).default([]),
  metaTitle: Joi.string().max(70).allow('', null),
  metaDescription: Joi.string().max(160).allow('', null),
  slug: Joi.string().lowercase(),
  options: optionsSchema,
  variants: variantsSchema,
  stockByLocation: stockByLocationSchema
});

const updateProductSchema = Joi.object({
  // moves the product to another of the seller's own verified brands
  brandId: Joi.string().hex().length(24),
  title: Joi.string().min(2).max(200),
  shortDescription: Joi.string().max(500),
  longDescription: Joi.string(),
  category: Joi.string(),
  subcategory: Joi.string().allow('', null),
  sku: Joi.string().uppercase(),
  price: Joi.number().greater(0),
  compareAtPrice: Joi.number().greater(0).messages({ 'number.greater': 'MRP must be greater than ₹0' }),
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
  dispatchTimeDays: Joi.number().integer().min(0).max(30),
  returnWindowDays: Joi.number().integer().min(0).max(90),
  images: Joi.array().items(Joi.string()),
  options: optionsSchema,
  variants: variantsSchema,
  stockByLocation: stockByLocationSchema
});

module.exports = {
  productSchema,
  updateProductSchema
};