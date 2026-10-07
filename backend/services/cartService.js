const Cart = require('../models/Cart');
const Product = require('../models/Product');
const inventory = require('./inventoryService');

const getCart = async (userId) => {
  let cart = await Cart.findOne({ userId }).populate({ path: 'items.productId', select: 'title price images stock brand variants options', populate: { path: 'brand', select: 'name slug logo' } });
  
  if (!cart) {
    cart = await Cart.create({ userId, items: [], totalAmount: 0 });
  }

  return cart;
};

const addToCart = async (userId, productId, quantity = 1, variantId = null) => {
  const product = await Product.findById(productId);
  if (!product) {
    throw new Error('Product not found');
  }

  if (!product.isActive || product.status !== 'approved') {
    throw new Error('Product is not available');
  }

  const sellable = inventory.resolveSellable(product, variantId);

  if (sellable.stock < quantity) {
    throw new Error('Insufficient stock');
  }

  let cart = await Cart.findOne({ userId });
  
  if (!cart) {
    cart = new Cart({ userId, items: [] });
  }

  const existingItemIndex = cart.items.findIndex(
    item => item.productId.toString() === String(productId) && String(item.variantId || '') === String(variantId || '')
  );

  if (existingItemIndex > -1) {
    const newQuantity = cart.items[existingItemIndex].quantity + quantity;
    
    if (newQuantity > sellable.stock) {
      throw new Error('Insufficient stock for requested quantity');
    }
    
    cart.items[existingItemIndex].quantity = newQuantity;
  } else {
    cart.items.push({
      productId,
      variantId: variantId || undefined,
      variantLabel: sellable.label || undefined,
      sku: sellable.sku,
      quantity,
      price: sellable.price,
      title: product.title,
      image: product.images?.[0] || ''
    });
  }

  cart.calculateTotal();
  await cart.save();
  
  await cart.populate({ path: 'items.productId', select: 'title price images stock brand variants options', populate: { path: 'brand', select: 'name slug logo' } });
  
  return cart;
};

const updateCartItem = async (userId, itemId, quantity) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new Error('Cart not found');
  }

  const itemIndex = cart.items.findIndex(
    item => item._id.toString() === itemId
  );

  if (itemIndex === -1) {
    throw new Error('Item not found in cart');
  }

  const product = await Product.findById(cart.items[itemIndex].productId);
  if (!product) {
    throw new Error('Product not found');
  }

  const sellable = inventory.resolveSellable(product, cart.items[itemIndex].variantId);
  if (quantity > sellable.stock) {
    throw new Error('Insufficient stock');
  }

  if (quantity <= 0) {
    cart.items.splice(itemIndex, 1);
  } else {
    cart.items[itemIndex].quantity = quantity;
  }

  cart.calculateTotal();
  await cart.save();
  
  await cart.populate({ path: 'items.productId', select: 'title price images stock brand variants options', populate: { path: 'brand', select: 'name slug logo' } });
  
  return cart;
};

const removeCartItem = async (userId, itemId) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new Error('Cart not found');
  }

  const itemIndex = cart.items.findIndex(
    item => item._id.toString() === itemId
  );

  if (itemIndex === -1) {
    throw new Error('Item not found in cart');
  }

  cart.items.splice(itemIndex, 1);
  cart.calculateTotal();
  await cart.save();
  
  await cart.populate({ path: 'items.productId', select: 'title price images stock brand variants options', populate: { path: 'brand', select: 'name slug logo' } });
  
  return cart;
};

const clearCart = async (userId) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new Error('Cart not found');
  }

  cart.items = [];
  cart.totalAmount = 0;
  await cart.save();
  
  return cart;
};

module.exports = {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart
};