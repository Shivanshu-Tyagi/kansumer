const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');

const httpError = (message, status) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

// `category` added so the customer-app Home page can derive an honest
// "Picked for you" signal (products in the same category as what the
// customer already saved) without a second round trip per item.
const POPULATE = 'title price images stock isActive rating reviewCount category variants options';

const getWishlist = async (userId) => {
  let wishlist = await Wishlist.findOne({ userId }).populate('items.productId', POPULATE);
  if (!wishlist) {
    wishlist = await Wishlist.create({ userId, items: [] });
  }
  return wishlist;
};

const addItem = async (userId, productId) => {
  const product = await Product.findById(productId);
  if (!product || product.status !== 'approved') throw httpError('Product not found', 404);

  let wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) {
    wishlist = new Wishlist({ userId, items: [] });
  }

  const alreadySaved = wishlist.items.some((item) => String(item.productId) === String(productId));
  if (!alreadySaved) {
    wishlist.items.push({ productId });
    await wishlist.save();
  }

  await wishlist.populate('items.productId', POPULATE);
  return wishlist;
};

const removeItem = async (userId, productId) => {
  const wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) throw httpError('Wishlist not found', 404);

  wishlist.items = wishlist.items.filter((item) => String(item.productId) !== String(productId));
  await wishlist.save();

  await wishlist.populate('items.productId', POPULATE);
  return wishlist;
};

module.exports = { getWishlist, addItem, removeItem };
