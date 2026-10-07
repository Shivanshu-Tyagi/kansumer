const Product = require('../models/Product');
const Brand = require('../models/Brand');
const { escapeRegex, scalar } = require('../utils/helpers');

const MIN_QUERY_LENGTH = 2;
const SUGGEST_LIMIT = 5;

/**
 * Lightweight autocomplete for the search box: up to 5 live, approved
 * products and up to 5 verified, active brands whose name matches `q`.
 * Reuses the same escaped-regex substring approach as
 * productService.getProducts (see the comment there — a $text index exists
 * too, but can't compose with other filters and scores differently) rather
 * than duplicating it.
 */
const suggest = async (rawQuery) => {
  const q = scalar(rawQuery);
  if (!q || q.trim().length < MIN_QUERY_LENGTH) {
    return { products: [], brands: [] };
  }

  const safe = escapeRegex(q.trim());
  const regex = { $regex: safe, $options: 'i' };

  const [products, brands] = await Promise.all([
    Product.find({
      isActive: true,
      status: 'approved',
      $or: [
        { title: regex },
        { sku: regex },
        { shortDescription: regex },
        { longDescription: regex },
      ],
    })
      .select('title slug images price')
      .limit(SUGGEST_LIMIT),
    Brand.find({
      verificationStatus: 'verified',
      isActive: true,
      name: regex,
    })
      .select('name slug logo')
      .limit(SUGGEST_LIMIT),
  ]);

  return {
    products: products.map((p) => ({
      id: p._id,
      slug: p.slug,
      title: p.title,
      image: p.images?.[0] || '',
      price: p.price,
    })),
    brands: brands.map((b) => ({
      id: b._id,
      name: b.name,
      slug: b.slug,
      logo: b.logo || '',
    })),
  };
};

module.exports = { suggest };
