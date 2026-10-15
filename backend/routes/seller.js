const express = require('express');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { uploadDocument, storeDocument } = require('../middleware/documentUpload');
const { upload: brandImage, resizeImage: resizeBrandImage } = require('../middleware/uploadMiddleware');
const {
  updateProfileSchema,
  pickupLocationSchema,
  pickupLocationUpdateSchema,
} = require('../utils/sellerProfileValidation');
const {
  isValidDocumentFilename,
  ownerIdFromFilename,
  verifyDocumentToken,
} = require('../utils/documentUrls');
const sellerProfile = require('../controllers/sellerProfileController');
const brandController = require('../controllers/brandController');
const settlementService = require('../services/settlementService');
const sellerPerformanceService = require('../services/sellerPerformanceService');
const Product = require('../models/Product');
const SellerOrder = require('../models/SellerOrder');
const Complaint = require('../models/Complaint');
const ReturnCase = require('../models/ReturnCase');

/* ------------------------------------------------------------------ */
/* Seller onboarding / KYC profile                                     */
/* ------------------------------------------------------------------ */
const sellerOnly = [authenticate, authorize('seller')];
const adminOnly = [authenticate, authorize('admin', 'superadmin')];

// Profile (any subset of sections can be sent to PUT)
router.get('/profile', ...sellerOnly, sellerProfile.getMyProfile);
router.put('/profile', ...sellerOnly, validate(updateProfileSchema), sellerProfile.updateMyProfile);
router.post('/profile/submit', ...sellerOnly, sellerProfile.submitOnboarding);

// Pickup / warehouse locations
router.post(
  '/profile/pickup-locations',
  ...sellerOnly,
  validate(pickupLocationSchema),
  sellerProfile.addPickupLocation,
);
router.put(
  '/profile/pickup-locations/:locationId',
  ...sellerOnly,
  validate(pickupLocationUpdateSchema),
  sellerProfile.updatePickupLocation,
);
router.delete('/profile/pickup-locations/:locationId', ...sellerOnly, sellerProfile.deletePickupLocation);

// KYC documents (multipart: field "document" + body "type")
router.post(
  '/profile/documents',
  ...sellerOnly,
  uploadDocument.single('document'),
  storeDocument,
  sellerProfile.uploadMyDocument,
);
router.delete('/profile/documents/:type', ...sellerOnly, sellerProfile.deleteMyDocument);

// Admin review
router.get('/profile/:userId', ...adminOnly, sellerProfile.getProfileByUserId);
router.patch('/profile/:userId/review', ...adminOnly, sellerProfile.reviewOnboarding);
router.get('/profile/:userId/performance', ...adminOnly, async (req, res, next) => {
  try {
    const performance = await sellerPerformanceService.getSellerPerformance(req.params.userId);
    res.json({ success: true, data: performance });
  } catch (error) {
    next(error);
  }
});

// Dispatch SLA compliance, cancellation/return/complaint rates — see
// services/sellerPerformanceService.js for exactly what each number means.
router.get('/performance', ...sellerOnly, async (req, res, next) => {
  try {
    const performance = await sellerPerformanceService.getSellerPerformance(req.user._id);
    res.json({ success: true, data: performance });
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------------ */
/* Brand profile — separate from KYC, its own verification gate        */
/* (see controllers/brandController.js). Can be started any time,      */
/* but products require both this AND seller approval (§00/§04 spec).  */
/* ------------------------------------------------------------------ */
router.get('/brands', ...sellerOnly, brandController.listMyBrands);
router.post('/brands', ...sellerOnly, brandController.createMyBrand);
router.put('/brands/:id', ...sellerOnly, brandController.updateMyBrand);
router.delete('/brands/:id', ...sellerOnly, brandController.deleteMyBrand);
router.get('/brands/:id', ...sellerOnly, brandController.getMyBrandById);
router.post('/brands/:id/submit', ...sellerOnly, brandController.submitMyBrand);
// Brand proof documents are private (served only to the owner and admin, like KYC documents)
const BRAND_DOC_TYPES = ['trademarkCertificate', 'authorisationLetter', 'purchaseInvoice', 'proofPhoto'];
router.post(
  '/brands/:id/documents',
  ...sellerOnly,
  (req, res, next) => { req.allowedDocumentTypes = BRAND_DOC_TYPES; next(); },
  uploadDocument.single('document'),
  storeDocument,
  brandController.uploadMyBrandDocument,
);
router.delete('/brands/:id/documents/:type', ...sellerOnly, brandController.deleteMyBrandDocument);
// The logo is shown on the storefront, so it is a normal public image
router.post('/brands/:id/logo', ...sellerOnly, brandImage.single('image'), resizeBrandImage, brandController.uploadMyBrandLogo);
// older single-brand endpoints (first brand), kept for existing clients
router.get('/brand', ...sellerOnly, brandController.getMyBrand);
router.put('/brand', ...sellerOnly, brandController.upsertMyBrand);

/* ------------------------------------------------------------------ */
/* Settlement — my ledger + payout history (see services/settlementService.js) */
/* ------------------------------------------------------------------ */
router.get('/settlement', ...sellerOnly, async (req, res, next) => {
  try {
    const result = await settlementService.getSellerLedger(req.user._id);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------------ */
/* KYC document download                                               */
/*                                                                     */
/* Files are never exposed through the public /uploads static route.   */
/* Access is granted either by a short-lived signed token (?t=...)     */
/* issued by the API for <img>/<a> tags, or by a Bearer token that     */
/* belongs to the owning seller or an admin.                           */
/* ------------------------------------------------------------------ */
const DOCS_DIR = path.join(__dirname, '../uploads/seller-docs');

router.get('/documents/:filename', optionalAuth, async (req, res, next) => {
  try {
    const filename = req.params.filename;
    if (!isValidDocumentFilename(filename)) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    const ownerId = ownerIdFromFilename(filename);
    const bySignedToken = typeof req.query.t === 'string' && verifyDocumentToken(req.query.t, filename);
    const isAdmin = req.userType === 'admin' || req.userType === 'superadmin';
    const isOwner = req.userType === 'seller' && req.user && String(req.user._id) === ownerId;

    if (!bySignedToken && !isAdmin && !isOwner) {
      return res.status(req.user ? 403 : 401).json({ success: false, message: 'Not authorized' });
    }

    const filePath = path.join(DOCS_DIR, filename);
    if (!filePath.startsWith(DOCS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.type(filename.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------------ */
/* Dashboard stats (seller only)                                       */
/* ------------------------------------------------------------------ */

router.get('/stats', ...sellerOnly, async (req, res, next) => {
  try {
    const sellerId = req.user._id;

    const totalProducts = await Product.countDocuments({ seller: sellerId });

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const previousPeriod = new Date(thirtyDaysAgo);
    previousPeriod.setDate(previousPeriod.getDate() - 30);

    const sellerOrders = await SellerOrder.find({ seller: sellerId });
    const totalOrders = sellerOrders.length;
    const pendingOrders = sellerOrders.filter((o) => o.status === 'pending').length;

    // Net earnings: what settles to this seller (payableAmount) for sub-orders that are still real sales. Cancelled, returned
    // and RTO are excluded, matching the gross figure on the Reports screen.
    const active = sellerOrders.filter((o) => !['cancelled', 'returned', 'rto'].includes(o.status));
    const totalRevenue = active.reduce((sum, o) => sum + o.payableAmount, 0);

    const lowStockProducts = await Product.countDocuments({
      seller: sellerId,
      $expr: { $lte: ['$stock', '$lowStockThreshold'] },
    });

    const previousOrdersCount = sellerOrders.filter(
      (o) => o.createdAt < thirtyDaysAgo && o.createdAt >= previousPeriod,
    ).length;
    const currentOrdersCount = sellerOrders.filter((o) => o.createdAt >= thirtyDaysAgo).length;

    const revenueGrowth = totalRevenue > 0 ? 100 : 0;
    const ordersGrowth =
      previousOrdersCount > 0 ? ((currentOrdersCount - previousOrdersCount) / previousOrdersCount) * 100 : 0;

    // Same "undispatched past deadline" definition the hourly SLA sweep uses
    // (see jobs/slaEnforcement.js) — pending/processing orders whose
    // dispatchDeadline has passed. Unlike the sweep's own query, this is a
    // live read-time count (no slaViolatedAt filter) so it always reflects
    // what's overdue right now, not just what the sweep has already claimed.
    const dispatchOverdueCount = await SellerOrder.countDocuments({
      seller: sellerId,
      status: { $in: ['pending', 'processing'] },
      dispatchDeadline: { $lt: new Date() },
    });

    // Same ownership scoping as complaintService.getMineAsSeller (seller:
    // sellerId) and the same "open" status that withOverdue/withOverdueMany
    // in that service treat as still needing a response ('escalated' has
    // already been picked up by admin, 'resolved' is done).
    const openComplaintsCount = await Complaint.countDocuments({
      seller: sellerId,
      status: 'open',
    });

    // Post-order-lifecycle audit finding: a return sitting at 'requested'
    // had NO ambient signal anywhere in the seller app — not on this
    // dashboard, not as a nav badge — unlike dispatch-overdue and open
    // complaints above. 'requested' is the one status that's genuinely this
    // seller's decision to make (approve/reject); once it moves past that,
    // it's either courier-driven or waiting on the customer/admin.
    const pendingReturnsCount = await ReturnCase.countDocuments({
      seller: sellerId,
      status: 'requested',
    });

    res.json({
      success: true,
      data: {
        totalRevenue,
        totalOrders,
        totalProducts,
        pendingOrders,
        lowStockProducts,
        revenueGrowth: Math.round(revenueGrowth),
        ordersGrowth: Math.round(ordersGrowth),
        dispatchOverdueCount,
        openComplaintsCount,
        pendingReturnsCount
      }
    });
  } catch (error) {
    next(error);
  }
});

// Real list, not just the /stats count — a seller needs to know WHICH
// products to restock, not just how many are low.
router.get('/products/low-stock', ...sellerOnly, async (req, res, next) => {
  try {
    const products = await Product.find({
      seller: req.user._id,
      isActive: true,
      $expr: { $lte: ['$stock', '$lowStockThreshold'] },
    })
      .select('title sku stock lowStockThreshold images')
      .sort({ stock: 1 });
    res.json({ success: true, data: products });
  } catch (error) {
    next(error);
  }
});

router.get('/revenue', ...sellerOnly, async (req, res, next) => {
  try {
    const sellerId = req.user._id;

    const fifteenDaysAgo = new Date();
    fifteenDaysAgo.setDate(fifteenDaysAgo.getDate() - 15);

    const sellerOrders = await SellerOrder.find({
      seller: sellerId,
      createdAt: { $gte: fifteenDaysAgo },
      status: { $ne: 'cancelled' },
    });

    const dailyData = {};

    for (let i = 0; i < 15; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyData[dateStr] = { revenue: 0, orders: 0 };
    }

    sellerOrders.forEach((so) => {
      const dateStr = so.createdAt.toISOString().split('T')[0];
      if (dailyData[dateStr]) {
        dailyData[dateStr].revenue += so.payableAmount;
        dailyData[dateStr].orders += 1;
      }
    });

    const revenueData = Object.keys(dailyData).map((date) => ({
      date,
      revenue: dailyData[date].revenue,
      orders: dailyData[date].orders
    })).sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      success: true,
      data: revenueData
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
