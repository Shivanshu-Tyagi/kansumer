const reviewService = require('../services/reviewService');

// Admin moderation queue
const getReviews = async (req, res, next) => {
  try {
    const reviews = await reviewService.getAllForAdmin();
    res.json({ success: true, data: reviews });
  } catch (error) {
    next(error);
  }
};

const updateReviewStatus = async (req, res, next) => {
  try {
    const review = await reviewService.updateStatus(req.params.id, req.body.status);
    res.json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
};

// Customer-facing: GET/POST /api/products/:id/reviews
const getForProduct = async (req, res, next) => {
  try {
    const result = await reviewService.getForProduct(req.params.id, req.user?._id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const createForProduct = async (req, res, next) => {
  try {
    const review = await reviewService.create(req.user._id, req.params.id, req.body);
    res.status(201).json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
};

// Seller-facing: GET /api/seller/reviews — only reviews on the seller's own products
const getForSeller = async (req, res, next) => {
  try {
    const reviews = await reviewService.getForSeller(req.user._id);
    res.json({ success: true, data: reviews });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReviews,
  updateReviewStatus,
  getForProduct,
  createForProduct,
  getForSeller,
};
