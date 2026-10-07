const wishlistService = require('../services/wishlistService');

const getWishlist = async (req, res, next) => {
  try {
    const wishlist = await wishlistService.getWishlist(req.user._id);
    res.json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
};

const addItem = async (req, res, next) => {
  try {
    const wishlist = await wishlistService.addItem(req.user._id, req.body.productId);
    res.status(200).json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
};

const removeItem = async (req, res, next) => {
  try {
    const wishlist = await wishlistService.removeItem(req.user._id, req.params.productId);
    res.json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
};

module.exports = { getWishlist, addItem, removeItem };
