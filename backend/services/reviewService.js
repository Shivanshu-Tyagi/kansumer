const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const SellerOrder = require('../models/SellerOrder');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

/** Recomputed from approved reviews only — a pending/rejected review never moves the product's public rating. */
const recomputeProductRating = async (productId) => {
  const [agg] = await Review.aggregate([
    { $match: { product: productId, status: 'approved' } },
    { $group: { _id: '$product', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.findByIdAndUpdate(productId, {
    rating: agg ? Math.round(agg.avgRating * 10) / 10 : 0,
    reviewCount: agg ? agg.count : 0,
  });
};

/** A customer may only review a product from a SellerOrder of theirs that has actually been delivered. */
const hasVerifiedPurchase = async (userId, productId) => {
  const orderIds = await Order.find({ userId }, '_id').lean();
  if (!orderIds.length) return false;
  return SellerOrder.exists({
    order: { $in: orderIds.map((o) => o._id) },
    status: 'delivered',
    'items.productId': productId,
  });
};

/** Create or update (resubmit) the calling customer's own review for a product — always goes back to 'pending' for re-moderation. */
const create = async (userId, productId, { rating, comment }) => {
  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    throw httpError('Rating must be a whole number between 1 and 5', 400);
  }
  if (!comment || !comment.trim()) {
    throw httpError('A review comment is required', 400);
  }

  const product = await Product.findById(productId);
  if (!product) throw httpError('Product not found', 404);

  const verified = await hasVerifiedPurchase(userId, productId);
  if (!verified) {
    throw httpError('You can only review products from an order that has been delivered to you', 403);
  }

  const review = await Review.findOneAndUpdate(
    { product: productId, user: userId },
    { rating: ratingNum, comment: comment.trim(), status: 'pending' },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  // A resubmitted review that was previously 'approved' just left the
  // approved pool (dropped back to 'pending' above) — the product's cached
  // aggregate would otherwise keep counting it until some other review is
  // separately moderated.
  await recomputeProductRating(productId);

  return review;
};

/** Public product page: approved reviews for everyone, plus the viewer's own (any status) if they have one. */
const getForProduct = async (productId, viewerUserId) => {
  const [reviews, mine] = await Promise.all([
    Review.find({ product: productId, status: 'approved' })
      .populate('user', 'name')
      .sort({ createdAt: -1 }),
    viewerUserId
      ? Review.findOne({ product: productId, user: viewerUserId }).populate('user', 'name')
      : null,
  ]);

  return { reviews, myReview: mine || null };
};

const getAllForAdmin = async () => {
  return Review.find().populate('product', 'title').populate('user', 'name email').sort({ createdAt: -1 });
};

const updateStatus = async (id, status) => {
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    throw httpError('status must be pending, approved or rejected', 400);
  }
  const review = await Review.findByIdAndUpdate(id, { status }, { new: true })
    .populate('product', 'title')
    .populate('user', 'name email');
  if (!review) throw httpError('Review not found', 404);

  await recomputeProductRating(review.product._id);
  return review;
};

/** Every review left on any of this seller's own products — never another seller's. */
const getForSeller = async (sellerId) => {
  const productIds = await Product.find({ seller: sellerId }, '_id').lean();
  return Review.find({ product: { $in: productIds.map((p) => p._id) } })
    .populate('product', 'title')
    .populate('user', 'name')
    .sort({ createdAt: -1 });
};

module.exports = {
  create,
  getForProduct,
  getAllForAdmin,
  updateStatus,
  getForSeller,
  recomputeProductRating,
};
