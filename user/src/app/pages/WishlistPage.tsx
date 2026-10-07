import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchWishlist, removeFromWishlist } from '../store/wishlistSlice';
import { useCart } from '../hooks/useCart';
import { Heart, ShoppingCart, Trash2, ArrowRight, Star } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ProductGridSkeleton } from '../components/Skeletons';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { toast } from 'sonner';
import { getImageUrl } from '../utils/imageHelper';

export const WishlistPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items, loading, error } = useSelector((state: RootState) => state.wishlist);
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { addToCart } = useCart();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    dispatch(fetchWishlist());
  }, [dispatch, isAuthenticated, navigate]);

  const handleRemove = async (productId: string, name: string) => {
    try {
      await dispatch(removeFromWishlist(productId)).unwrap();
      toast.success(`${name} removed from wishlist`);
    } catch (err) {
      toast.error('Failed to remove item');
    }
  };

  const handleAddToCart = (product: any) => {
    addToCart(product, 1);
  };

  if (loading && items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--secondary)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <ProductGridSkeleton count={6} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center p-4">
        <div className="text-center bg-white p-12 rounded-lg shadow-2xl shadow-[var(--accent)]/5 border border-[var(--border)] max-w-lg w-full">
          <div className="bg-red-50 h-32 w-32 rounded-full flex items-center justify-center mx-auto mb-8 text-red-400">
            <Heart className="h-16 w-16" />
          </div>
          <h2 className="text-4xl font-bold text-[var(--foreground)] mb-4">Something went wrong</h2>
          <p className="text-[var(--muted-foreground)] mb-10 text-lg leading-relaxed">We couldn't load your wishlist. Please try again.</p>
          <Button
            onClick={() => dispatch(fetchWishlist())}
            className="w-full h-16 text-xl font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg shadow-xl shadow-[var(--accent)]/20"
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center p-4">
        <div className="text-center bg-white p-12 rounded-lg shadow-2xl shadow-[var(--accent)]/5 border border-[var(--border)] max-w-lg w-full">
          <div className="bg-red-50 h-32 w-32 rounded-full flex items-center justify-center mx-auto mb-8 text-red-400">
            <Heart className="h-16 w-16" />
          </div>
          <h2 className="text-4xl font-bold text-[var(--foreground)] mb-4">Your wishlist is empty</h2>
          <p className="text-[var(--muted-foreground)] mb-10 text-lg leading-relaxed">
            Save products you love here so you can find them again later.
          </p>
          <Button
            onClick={() => navigate('/products')}
            className="w-full h-16 text-xl font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg shadow-xl shadow-[var(--accent)]/20"
          >
            Browse Products
            <ArrowRight className="ml-3 h-6 w-6" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--secondary)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-10">
          <h1 className="font-display text-4xl md:text-5xl text-[var(--foreground)] tracking-tight">My Wishlist</h1>
          <p className="text-[var(--muted-foreground)] mt-2 font-medium">
            <span className="text-[var(--accent)] font-bold">{items.length} saved {items.length === 1 ? 'item' : 'items'}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {items.map((item: any) => {
            const product = item.productId;
            if (!product) return null;
            const productId = product._id;
            const outOfStock = !product.isActive || product.stock <= 0;
            return (
              <div
                key={productId}
                className="bg-white rounded-xl border border-[var(--border)] overflow-hidden shadow-sm hover:shadow-xl hover:shadow-sm transition-all flex flex-col"
              >
                <Link to={`/product/${productId}`} className="block aspect-square bg-[var(--secondary)] p-6">
                  <ImageWithFallback
                    src={getImageUrl(product.images?.[0])}
                    alt={product.title}
                    className="w-full h-full object-contain"
                  />
                </Link>
                <div className="p-6 flex flex-col flex-1">
                  <Link to={`/product/${productId}`} className="font-bold text-[var(--foreground)] hover:text-[var(--accent)] transition-colors line-clamp-2 mb-2">
                    {product.title}
                  </Link>
                  {product.reviewCount > 0 && (
                    <div className="flex items-center gap-1 mb-3 text-xs text-[var(--muted-foreground)]">
                      <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                      <span className="font-bold text-[var(--foreground)]">{product.rating}</span>
                      <span>({product.reviewCount})</span>
                    </div>
                  )}
                  <p className="text-2xl font-bold text-[var(--foreground)] mb-4">₹{(product.price || 0).toLocaleString()}</p>
                  {outOfStock && (
                    <p className="text-xs font-bold text-red-500 uppercase tracking-wide mb-3">Currently unavailable</p>
                  )}
                  <div className="mt-auto flex items-center gap-2">
                    <Button
                      onClick={() => handleAddToCart(product)}
                      disabled={outOfStock}
                      className="flex-1 bg-[var(--primary)] hover:bg-[var(--primary-hover)] font-bold"
                    >
                      <ShoppingCart className="h-4 w-4 mr-2" />
                      Add to Cart
                    </Button>
                    <button
                      onClick={() => handleRemove(productId, product.title)}
                      className="h-10 w-10 rounded-xl flex items-center justify-center text-[var(--muted-foreground)] hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
                      title="Remove from wishlist"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
