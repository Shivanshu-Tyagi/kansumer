const productService = require('../services/productService');
const bulkUploadService = require('../services/bulkUploadService');

// Who is asking — lets the service show a seller/admin their own non-approved products
const viewer = (req) => (req.user ? { user: req.user, userType: req.userType } : null);

const createProduct = async (req, res, next) => {
  try {
    const product = await productService.createProduct(req.body, {
      user: req.user,
      userType: req.userType
    });
    res.status(201).json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

const getProducts = async (req, res, next) => {
  try {
    const sellerId = req.user?.role === 'seller' ? req.user._id : null;
    const isStaff = ['admin', 'superadmin'].includes(req.userType);
    const result = await productService.getProducts(req.query, sellerId, { isStaff });
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id, viewer(req));
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

const getProductBySlug = async (req, res, next) => {
  try {
    const product = await productService.getProductBySlug(req.params.slug, viewer(req));
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    if (req.userType === 'seller') {
      // Only admins may feature products or mark them as Editor's Picks
      delete req.body.isFeatured;
      delete req.body.isEditorsPick;
      delete req.body.editorsNote;
      // Moderation state is admin-only — a seller must not be able to
      // re-approve their own rejected product
      delete req.body.status;
      delete req.body.rejectionReason;
      delete req.body.reviewedAt;
    }
    const product = await productService.updateProduct(req.params.id, req.body, req.user);
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

const deleteProduct = async (req, res, next) => {
  try {
    const result = await productService.deleteProduct(req.params.id, req.user);
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
};

const uploadProducts = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }

    const result = await bulkUploadService.bulkUploadProducts(req.file.buffer, req.user._id, req.body?.brandId || null);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const { sendCsv } = require('../utils/csv');

const exportProducts = async (req, res, next) => {
  try {
    const sellerId = req.user?.role === 'seller' ? req.user._id : null;
    const isStaff = ['admin', 'superadmin'].includes(req.userType);
    const { headers, rows } = await productService.exportProducts(req.query, sellerId, { isStaff });
    sendCsv(res, 'products', headers, rows);
  } catch (error) {
    next(error);
  }
};

const exportInventory = async (req, res, next) => {
  try {
    const sellerId = req.user?.role === 'seller' ? req.user._id : null;
    const { headers, rows } = await productService.exportInventory(req.query, sellerId);
    sendCsv(res, 'inventory', headers, rows);
  } catch (error) {
    next(error);
  }
};

const getModerationCounts = async (req, res, next) => {
  try {
    const sellerId = req.user?.role === 'seller' ? req.user._id : null;
    res.json({ success: true, data: await productService.getModerationCounts(sellerId) });
  } catch (error) {
    next(error);
  }
};

const getFacets = async (req, res, next) => {
  try {
    res.json({ success: true, data: await productService.getFacets(req.query) });
  } catch (error) {
    next(error);
  }
};

const getCategories = async (req, res, next) => {
  try {
    const categories = await productService.getCategories();
    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    next(error);
  }
};

const getBrands = async (req, res, next) => {
  try {
    const brands = await productService.getBrands();
    res.json({
      success: true,
      data: brands
    });
  } catch (error) {
    next(error);
  }
};

const getFeaturedProducts = async (req, res, next) => {
  try {
    const products = await productService.getFeaturedProducts(req.query.limit);
    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

const getNewArrivals = async (req, res, next) => {
  try {
    const products = await productService.getNewArrivals(req.query.limit);
    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

const updateProductStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['pending', 'approved', 'rejected', 'blocked'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be one of pending, approved, rejected, blocked'
      });
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if ((status === 'rejected' || status === 'blocked') && !reason) {
      return res.status(400).json({
        success: false,
        message: `A reason is required when ${status === 'blocked' ? 'blocking' : 'rejecting'} a product`
      });
    }
    const product = await productService.setModerationStatus(req.params.id, status, reason);
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFacets,
  exportProducts,
  exportInventory,
  getModerationCounts,
  createProduct,
  getProducts,
  getProductById,
  getProductBySlug,
  updateProduct,
  deleteProduct,
  updateProductStatus,
  uploadProducts,
  getCategories,
  getBrands,
  getFeaturedProducts,
  getNewArrivals
};