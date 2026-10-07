import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import {
  addToCart as addToCartThunk,
  updateCartItem as updateCartItemThunk,
  removeFromCart as removeFromCartThunk,
  clearCart as clearCartThunk,
  clearError,
} from '../store/cartSlice';
import { toast } from 'sonner';

// Adds/updates/removes go through the real cart API (cartSlice's thunks) so
// the state here always matches what CartPage's fetchCart() will load —
// this used to dispatch *Local reducers that only touched Redux state, so
// an item added from a ProductCard/wishlist looked added (toast + navbar
// count) but wasn't actually saved, and vanished the moment the basket page
// fetched the real (item-less) server cart.
export const useCart = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items, loading, error, total, itemCount } = useSelector((state) => state.cart);

  const addToCart = async (product, quantity = 1, variantId) => {
    const displayName = product.title || product.name || 'Product';
    const productId = product._id || product.id;
    // A product sold per-variant (size / colour ...) can't be added blind —
    // send the shopper to its page to choose, instead of failing here.
    if (product.variants?.length && !variantId) {
      toast.info('Choose your options first');
      navigate(`/product/${productId}`);
      return;
    }
    try {
      await dispatch(addToCartThunk({ productId, quantity, variantId })).unwrap();
      toast.success(`${displayName} added to cart`);
    } catch (err) {
      // Only an auth failure means "log in" — anything else (out of stock,
      // option unavailable ...) is the server's own, more useful message.
      const message = typeof err === 'string' ? err : '';
      if (message && !/authorized|token|login|expired/i.test(message)) {
        toast.error(message);
      } else {
        toast.error('Failed to add to cart. Try logging in first.');
        navigate('/login');
      }
    }
  };

  const updateQuantity = async (itemId, quantity) => {
    if (quantity < 1) {
      removeItem(itemId);
      return;
    }
    try {
      await dispatch(updateCartItemThunk({ itemId, quantity })).unwrap();
    } catch (err) {
      toast.error('Failed to update quantity');
    }
  };

  const removeItem = async (itemId) => {
    try {
      await dispatch(removeFromCartThunk(itemId)).unwrap();
      toast.success('Item removed from cart');
    } catch (err) {
      toast.error('Failed to remove item');
    }
  };

  const clearCart = async () => {
    try {
      await dispatch(clearCartThunk()).unwrap();
      toast.success('Cart cleared');
    } catch (err) {
      toast.error('Failed to clear cart');
    }
  };

  const handleClearError = () => {
    dispatch(clearError());
  };

  return {
    items,
    loading,
    error,
    total,
    itemCount,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    clearError: handleClearError,
  };
};
