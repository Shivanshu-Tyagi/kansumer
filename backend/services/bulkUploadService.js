const XLSX = require('xlsx');
const Product = require('../models/Product');
const Brand = require('../models/Brand');
const { blockReason } = require('../utils/brandRequirements');
const SellerProfile = require('../models/SellerProfile');
const { createSlug, parseNumber } = require('../utils/helpers');
const { listingProblems } = require('../utils/listingRules');
const CATEGORIES = require('../utils/categoryData');

const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.category));

// Every row is listed under one of the uploading seller's own verified brands.
// An optional "Brand" column names it (matched against the seller's brands, ignoring
// capitals). A blank cell uses the brand chosen for the whole upload, or the seller's
// only brand; a seller with several brands must say which one.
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
    'dispatch days': 'dispatchTimeDays',
    'dispatch time days': 'dispatchTimeDays',
    'return window days': 'returnWindowDays',
    'return days': 'returnWindowDays',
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

  // Same honesty rules as the product form (MRP required, price ≤ MRP, sensible text).
  // Photos can't come from a spreadsheet, so they're not required here.
  listingProblems(
    { title, shortDescription, longDescription, price: parseNumber(price), compareAtPrice: parseNumber(compareAtPrice) },
    { requireMrp: true }
  ).forEach((p) => errors.push(`Row ${index + 1}: ${p.message}`));

  // Optional per-product service levels. Blank = use the seller's own agreement defaults (filled in below).
  const sla = (raw, label, max) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') return undefined;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > max) {
      errors.push(`Row ${index + 1}: ${label} must be a whole number from 0 to ${max}`);
      return undefined;
    }
    return n;
  };
  const dispatchTimeDays = sla(normalizedRow.dispatchTimeDays, 'Dispatch Days', 30);
  const returnWindowDays = sla(normalizedRow.returnWindowDays, 'Return Window Days', 90);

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
      dispatchTimeDays,
      returnWindowDays,
      brandCell: normalizedRow.brand,
      metaTitle: metaTitle?.toString().trim() || '',
      metaDescription: metaDescription?.toString().trim() || '',
      slug: slug?.toString().trim().toLowerCase() || createSlug(title)
    }
  };
};

const bulkUploadProducts = async (fileBuffer, sellerId, defaultBrandId = null) => {
  if (!sellerId) {
    throw new Error('Seller is required for bulk upload');
  }

  const sellerBrands = await Brand.find({ seller: sellerId }).select('+authorisation');
  const usable = (b) => !blockReason(b);
  if (!sellerBrands.some(usable)) {
    const error = new Error('Your brand must be verified by admin before you can bulk upload products');
    error.statusCode = 403;
    throw error;
  }
  const byName = new Map(sellerBrands.map((b) => [b.name.trim().toLowerCase(), b]));
  let defaultBrand = null;
  if (defaultBrandId) {
    defaultBrand = sellerBrands.find((b) => String(b._id) === String(defaultBrandId));
    if (!defaultBrand) {
      const error = new Error('The brand chosen for this upload is not one of your brands');
      error.statusCode = 400;
      throw error;
    }
    if (!usable(defaultBrand)) {
      const error = new Error('"' + defaultBrand.name + '" is not verified yet, so products cannot be listed under it');
      error.statusCode = 403;
      throw error;
    }
  } else if (sellerBrands.length === 1) {
    defaultBrand = sellerBrands[0];
  }
  // Which of the seller's brands a row belongs to; returns { brand } or { error }
  const brandForRow = (cell) => {
    const wanted = String(cell ?? '').trim();
    if (!wanted) {
      return defaultBrand ? { brand: defaultBrand } : { error: 'Brand is required: you have several brands, so name one in the Brand column' };
    }
    const found = byName.get(wanted.toLowerCase());
    if (!found) return { error: 'Brand "' + wanted + '" is not one of your brands' };
    if (!usable(found)) return { error: 'Brand "' + wanted + '" is not verified yet' };
    return { brand: found };
  };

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
    const picked = brandForRow(productData.brandCell);
    if (picked.error) errors.push(`Row ${index + 1}: ${picked.error}`);
    delete productData.brandCell;
    // Run the real model validation per row (price/stock/weight bounds, enums)
    // so one bad row is reported by row number instead of failing the whole batch
    if (errors.length === 0) {
      productData.brand = picked.brand._id;
      const modelError = new Product({ ...productData, seller: sellerId }).validateSync();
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
    // Every imported product gets explicit service levels: the row's own, else the seller's agreement defaults
    const profile = await SellerProfile.findOne({ user: sellerId }, 'agreement.sla.dispatchTimeDays agreement.sla.returnWindowDays pickupLocations').lean();
    // Imported stock starts in the seller's default warehouse (the seller can split it later)
    const homes = (profile?.pickupLocations || []).filter((l) => l.isActive !== false);
    const home = homes.find((l) => l.isDefault) || homes[0];
    const defaultDispatch = profile?.agreement?.sla?.dispatchTimeDays ?? 2;
    const defaultReturn = profile?.agreement?.sla?.returnWindowDays ?? 7;
    await Product.insertMany(
      validProducts.map((p) => ({
        ...p,
        dispatchTimeDays: p.dispatchTimeDays ?? defaultDispatch,
        returnWindowDays: p.returnWindowDays ?? defaultReturn,
        ...(home ? { stockByLocation: [{ locationId: home.locationId, variantSku: null, stock: p.stock || 0 }] } : {}),
        seller: sellerId,
      })),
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