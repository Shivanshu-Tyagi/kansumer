const XLSX = require('xlsx');
const Product = require('../models/Product');
const Brand = require('../models/Brand');
const { createSlug, parseNumber } = require('../utils/helpers');
const CATEGORIES = require('../utils/categoryData');

const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.category));

// Every row is listed under the uploading seller's own verified brand —
// a "Brand" column is no longer read even if present in the sheet, since a
// seller can only ever list under the one brand tied to their account.
const REQUIRED_COLUMNS = [
  'Title', 'Short Description', 'Long Description', 'Category',
  'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock',
  'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug'
];

const mapColumnName = (header) => {
  const mapping = {
    'title': 'title',
    'product name': 'title',
    'product title': 'title',
    'name': 'title',
    'brand': 'brand',
    'brand name': 'brand',
    'short description': 'shortDescription',
    'short description': 'shortDescription',
    'short_desc': 'shortDescription',
    'long description': 'longDescription',
    'long description': 'longDescription',
    'long_desc': 'longDescription',
    'description': 'longDescription',
    'category': 'category',
    'subcategory': 'subcategory',
    'sub category': 'subcategory',
    'sku': 'sku',
    'product sku': 'sku',
    'price': 'price',
    'selling price': 'price',
    'compare at price': 'compareAtPrice',
    'compare at price': 'compareAtPrice',
    'compare price': 'compareAtPrice',
    'mrp': 'compareAtPrice',
    'cost': 'cost',
    'cost price': 'cost',
    'stock': 'stock',
    'quantity': 'stock',
    'inventory': 'stock',
    'weight': 'weight',
    'weight unit': 'weightUnit',
    'weightunit': 'weightUnit',
    'meta title': 'metaTitle',
    'meta title': 'metaTitle',
    'meta_title': 'metaTitle',
    'meta description': 'metaDescription',
    'meta description': 'metaDescription',
    'meta_description': 'metaDescription',
    'url slug': 'slug',
    'slug': 'slug',
    'urlslug': 'slug',
    'url': 'slug'
  };
  return mapping[header.toLowerCase().trim()] || header.toLowerCase().replace(/\s+/g, '');
};

const validateRow = (row, index, existingSkus, existingSlugs) => {
  const errors = [];
  const normalizedRow = {};
  
  Object.keys(row).forEach(key => {
    const mappedKey = mapColumnName(key);
    normalizedRow[mappedKey] = row[key];
  });

  const title = normalizedRow.title;
  const shortDescription = normalizedRow.shortDescription;
  const longDescription = normalizedRow.longDescription;
  const category = normalizedRow.category;
  const subcategory = normalizedRow.subcategory;
  const sku = normalizedRow.sku;
  const price = normalizedRow.price;
  const compareAtPrice = normalizedRow.compareAtPrice;
  const cost = normalizedRow.cost;
  const stock = normalizedRow.stock;
  const weight = normalizedRow.weight;
  const weightUnit = normalizedRow.weightUnit;
  const metaTitle = normalizedRow.metaTitle;
  const metaDescription = normalizedRow.metaDescription;
  const slug = normalizedRow.slug || (title ? createSlug(title) : '');

  if (!title || title.toString().trim() === '') {
    errors.push(`Row ${index + 1}: Title is required`);
  }

  if (!shortDescription || shortDescription.toString().trim() === '') {
    errors.push(`Row ${index + 1}: Short Description is required`);
  }

  if (!longDescription || longDescription.toString().trim() === '') {
    errors.push(`Row ${index + 1}: Long Description is required`);
  }

  if (!category || category.toString().trim() === '') {
    errors.push(`Row ${index + 1}: Category is required`);
  }

  if (!sku || sku.toString().trim() === '') {
    errors.push(`Row ${index + 1}: SKU is required`);
  }

  if (price === undefined || price === null || price === '') {
    errors.push(`Row ${index + 1}: Price is required`);
  }

  if (existingSkus.has(sku?.toString().toUpperCase())) {
    errors.push(`Row ${index + 1}: SKU "${sku}" already exists in database`);
  }

  if (existingSlugs.has(slug?.toString().toLowerCase())) {
    errors.push(`Row ${index + 1}: URL Slug "${slug}" already exists in database`);
  }

  const skuUpper = sku?.toString().toUpperCase();
  const slugLower = slug?.toString().toLowerCase();
  
  if (skuUpper) existingSkus.add(skuUpper);
  if (slugLower) existingSlugs.add(slugLower);

  return {
    isValid: errors.length === 0,
    errors,
    productData: {
      title: title?.toString().trim() || '',
      shortDescription: shortDescription?.toString().trim() || '',
      longDescription: longDescription?.toString().trim() || '',
      category: category?.toString().trim() || '',
      subcategory: subcategory?.toString().trim() || '',
      sku: sku?.toString().trim().toUpperCase() || '',
      price: parseNumber(price),
      compareAtPrice: parseNumber(compareAtPrice) || 0,
      cost: parseNumber(cost) || 0,
      stock: parseNumber(stock) || 0,
      weight: parseNumber(weight) || 0,
      weightUnit: weightUnit?.toString().toLowerCase() || 'kg',
      metaTitle: metaTitle?.toString().trim() || '',
      metaDescription: metaDescription?.toString().trim() || '',
      slug: slug?.toString().trim().toLowerCase() || createSlug(title)
    }
  };
};

const bulkUploadProducts = async (fileBuffer, sellerId) => {
  if (!sellerId) {
    throw new Error('Seller is required for bulk upload');
  }

  const brand = await Brand.findOne({ seller: sellerId });
  if (!brand || brand.verificationStatus !== 'verified' || !brand.isActive) {
    const error = new Error('Your brand must be verified by admin before you can bulk upload products');
    error.statusCode = 403;
    throw error;
  }

  const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

  if (!data || data.length === 0) {
    throw new Error('No data found in the file');
  }

  const headers = Object.keys(data[0]);
  const missingColumns = REQUIRED_COLUMNS.filter(col => 
    !headers.some(h => h.toLowerCase().replace(/\s+/g, '') === col.toLowerCase().replace(/\s+/g, ''))
  );

  if (missingColumns.length > 0) {
    throw new Error(`Missing required columns: ${missingColumns.join(', ')}`);
  }

  const existingProducts = await Product.find({}, { sku: 1, slug: 1 });
  const existingSkus = new Set(existingProducts.map(p => p.sku));
  const existingSlugs = new Set(existingProducts.map(p => p.slug));

  const validProducts = [];
  const errorRows = [];

  data.forEach((row, index) => {
    const { isValid, errors, productData } = validateRow(row, index, existingSkus, existingSlugs);

    if (isValid && !VALID_CATEGORIES.has(productData.category)) {
      errors.push(`Row ${index + 1}: Category "${productData.category}" is not one of the platform's categories`);
    }
    // Run the real model validation per row (price/stock/weight bounds, enums)
    // so one bad row is reported by row number instead of failing the whole batch
    if (errors.length === 0) {
      const modelError = new Product({ ...productData, seller: sellerId, brand: brand._id }).validateSync();
      if (modelError) {
        Object.values(modelError.errors).forEach((e) => errors.push(`Row ${index + 1}: ${e.message}`));
      }
    }

    if (errors.length === 0) {
      validProducts.push(productData);
    } else {
      errorRows.push({ row: index + 1, errors });
    }
  });

  if (validProducts.length > 0) {
    await Product.insertMany(
      validProducts.map((p) => ({ ...p, seller: sellerId, brand: brand._id })),
    );
  }

  return {
    success: true,
    totalRows: data.length,
    successful: validProducts.length,
    failed: errorRows.length,
    errors: errorRows
  };
};

module.exports = { bulkUploadProducts };