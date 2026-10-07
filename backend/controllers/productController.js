const productService = require('../services/productService');
const bulkUploadService = require('../services/bulkUploadService');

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
    const product = await productService.getProductById(req.params.id);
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
    const product = await productService.getProductBySlug(req.params.slug);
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

    const result = await bulkUploadService.bulkUploadProducts(req.file.buffer, req.user._id);
    
    res.json({
      success: true,
      data: result
    });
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
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be one of pending, approved, rejected'
      });
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (status === 'rejected' && !reason) {
      return res.status(400).json({
        success: false,
        message: 'A reason is required when rejecting a product'
      });
    }
    const product = await productService.updateProduct(req.params.id, {
      status,
      rejectionReason: status === 'rejected' ? reason : undefined
    });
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