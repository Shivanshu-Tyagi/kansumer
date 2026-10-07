import { useSelector, useDispatch } from 'react-redux';
import { addToWishlist, removeFromWishlist } from '../store/wishlistSlice';
import { toast } from 'sonner';

export const useWishlist = () => {
  const dispatch = useDispatch();
  const { items, loading, error } = useSelector((state) => state.wishlist);
  const { isAuthenticated } = useSelector((state) => state.auth);

  const isWishlisted = (productId) =>
    items.some((item) => (item.productId?._id || item.productId) === productId);

  const toggleWishlist = async (productId, displayName = 'Item') => {
    if (!isAuthenticated) {
      toast.error('Please log in to save items to your wishlist');
      return;
    }
    try {
      if (isWishlisted(productId)) {
        await dispatch(removeFromWishlist(productId)).unwrap();
        toast.success(`${displayName} removed from wishlist`);
      } else {
        await dispatch(addToWishlist(productId)).unwrap();
        toast.success(`${displayName} added to wishlist`);
      }
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to update wishlist');
    }
  };

  return {
    items,
    loading,
    error,
    isWishlisted,
    toggleWishlist,
  };
};
