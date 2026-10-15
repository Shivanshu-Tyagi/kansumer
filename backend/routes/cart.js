const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cartController');
const { validate } = require('../middleware/validation');
const { addToCartSchema, updateCartItemSchema } = require('../utils/orderValidation');
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, cartController.getCart);
router.get('/shipping', authenticate, cartController.getShipping);
router.post('/', authenticate, validate(addToCartSchema), cartController.addToCart);
router.put('/:itemId', authenticate, validate(updateCartItemSchema), cartController.updateCartItem);
router.delete('/:itemId', authenticate, cartController.removeCartItem);
router.delete('/', authenticate, cartController.clearCart);

module.exports = router;