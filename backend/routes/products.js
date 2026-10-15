const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const reviewController = require('../controllers/reviewController');
const { validate } = require('../middleware/validation');
const { productSchema, updateProductSchema } = require('../utils/productValidation');
const { authenticate, authorize, optionalAuth, requireApprovedSeller } = require('../middleware/auth');
const multer = require('multer');

// Bulk upload: spreadsheet kept in memory, max 5MB, spreadsheet types only
const SPREADSHEET_MIME = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/octet-stream',
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const okExt = /\.(xlsx|xls|csv)$/i.test(file.originalname || '');
    if (okExt && SPREADSHEET_MIME.has(file.mimetype)) return cb(null, true);
    const err = new Error('Only .xlsx, .xls or .csv files are allowed');
    err.statusCode = 400;
    cb(err, false);
  },
});

// Sellers must be approved before they can manage a catalogue
const catalogueManagers = [authenticate, authorize('admin', 'superadmin', 'seller'), requireApprovedSeller];

router.get('/', optionalAuth, productController.getProducts);
router.get('/export', authenticate, authorize('admin', 'superadmin', 'seller'), productController.exportProducts);
router.get('/export/inventory', authenticate, authorize('admin', 'superadmin', 'seller'), productController.exportInventory);
router.get('/moderation-counts', authenticate, authorize('admin', 'superadmin', 'seller'), productController.getModerationCounts);
router.get('/facets', productController.getFacets);
router.get('/categories', productController.getCategories);
router.get('/brands', productController.getBrands);
router.get('/featured', productController.getFeaturedProducts);
router.get('/new-arrivals', productController.getNewArrivals);
router.get('/slug/:slug', optionalAuth, productController.getProductBySlug);
router.get('/:id', optionalAuth, productController.getProductById);
router.get('/:id/reviews', optionalAuth, reviewController.getForProduct);
router.post('/:id/reviews', authenticate, reviewController.createForProduct);

router.post('/', ...catalogueManagers, validate(productSchema), productController.createProduct);
router.put('/:id', ...catalogueManagers, validate(updateProductSchema), productController.updateProduct);
router.delete('/:id', ...catalogueManagers, productController.deleteProduct);
router.patch('/:id/status', authenticate, authorize('admin', 'superadmin'), productController.updateProductStatus);

router.post('/upload', ...catalogueManagers, upload.single('file'), productController.uploadProducts);

module.exports = router;
