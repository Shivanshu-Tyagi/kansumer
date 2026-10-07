import { Link } from 'react-router';
import { ShoppingBag, Star, Heart } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { ImageWithFallback } from './figma/ImageWithFallback';
import { getImageUrl } from '../utils/imageHelper';

interface ProductCardProps {
  product: {
    _id?: string;
    id?: string;
    title?: string;
    name?: string;
    price: number;
    compareAtPrice?: number;
    images?: string[];
    image?: string;
    rating?: number;
    reviewCount?: number;
    category?: string;
    sku?: string;
    stock?: number;
    variants?: { price: number }[];
    lowStockThreshold?: number;
    createdAt?: string;
    brand?: { name?: string; slug?: string } | string;
  };
}

const NEW_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

// Every badge here is derived from a real field — nothing decorative.
export const ProductCard = ({ product }: ProductCardProps) => {
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const productId = product._id || product.id || '';
  const productName = product.title || product.name || 'Untitled Product';
  const productImage = getImageUrl(product.images?.[0] || product.image);
  const hoverImage = product.images?.[1] ? getImageUrl(product.images[1]) : null;
  const hasReviews = (product.reviewCount || 0) > 0;
  const brandName = typeof product.brand === 'string' ? product.brand : product.brand?.name;
  const hasDiscount = (product.compareAtPrice || 0) > product.price;
  const discountPercent = hasDiscount
    ? Math.round(((product.compareAtPrice! - product.price) / product.compareAtPrice!) * 100)
    : 0;
  const hasVariants = (product.variants?.length || 0) > 0;
  const priceFrom = hasVariants && product.variants!.some((v) => v.price !== product.variants![0].price);
  const soldOut = product.stock !== undefined && product.stock <= 0;
  const lowStock =
    !soldOut && product.stock !== undefined && product.stock <= (product.lowStockThreshold ?? 5);
  const isNew = !!product.createdAt && Date.now() - new Date(product.createdAt).getTime() < NEW_WINDOW_MS;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!soldOut) addToCart(product, 1);
  };

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(productId, productName);
  };

  return (
    <Link to={`/product/${productId}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[var(--secondary)]">
        <ImageWithFallback
          src={productImage}
          alt={productName}
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 group-hover:scale-[1.03] ${soldOut ? 'opacity-60' : ''}`}
        />
        {hoverImage && (
          <ImageWithFallback
            src={hoverImage}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {soldOut ? (
            <span className="rounded-md bg-[var(--foreground)] px-2 py-1 text-[11px] font-semibold text-white">Sold out</span>
          ) : (
            <>
              {hasDiscount && (
                <span className="rounded-md bg-[var(--success)] px-2 py-1 text-[11px] font-semibold text-white">
                  {discountPercent}% off
                </span>
              )}
              {isNew && !hasDiscount && (
                <span className="rounded-md bg-[var(--card)] px-2 py-1 text-[11px] font-semibold text-[var(--foreground)] shadow-sm">New</span>
              )}
              {lowStock && (
                <span className="rounded-md bg-[var(--card)] px-2 py-1 text-[11px] font-semibold text-[var(--warning)] shadow-sm">
                  Only {product.stock} left
                </span>
              )}
            </>
          )}
        </div>

        <button
          onClick={handleToggleWishlist}
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--card)]/95 text-[var(--foreground)]/70 shadow-sm transition-all hover:text-[var(--accent)] active:scale-90"
          aria-label={isWishlisted(productId) ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart className={`h-4 w-4 ${isWishlisted(productId) ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}`} />
        </button>

        {/* Touch + small screens: always-visible compact button */}
        {!soldOut && (
          <button
            onClick={handleAddToCart}
            className="absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] shadow-lg active:scale-90 lg:hidden"
            aria-label={hasVariants ? `Choose options for ${productName}` : `Add ${productName} to cart`}
          >
            <ShoppingBag className="h-4 w-4" />
          </button>
        )}

        {/* Desktop: full-width bar on hover / keyboard focus */}
        {!soldOut && (
          <button
            onClick={handleAddToCart}
            className="absolute inset-x-2.5 bottom-2.5 hidden h-10 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] text-sm font-semibold text-[var(--primary-foreground)] opacity-0 shadow-lg transition-all duration-200 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 lg:flex"
            aria-label={hasVariants ? `Choose options for ${productName}` : `Add ${productName} to cart`}
          >
            <ShoppingBag className="h-4 w-4" />
            {hasVariants ? 'Choose options' : 'Add to cart'}
          </button>
        )}
      </div>

      <div className="pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-[var(--muted-foreground)]">{brandName || 'Marketplace'}</span>
          {hasReviews && (
            <span className="flex shrink-0 items-center gap-1 text-xs text-[var(--foreground)]">
              <Star className="h-3 w-3 fill-[var(--brass)] text-[var(--brass)]" />
              <span className="font-semibold">{Number(product.rating).toFixed(1)}</span>
              <span className="text-[var(--muted-foreground)]">({product.reviewCount})</span>
            </span>
          )}
        </div>

        <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-[var(--foreground)] group-hover:text-[var(--accent)] transition-colors">
          {productName}
        </h3>

        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-base font-semibold text-[var(--foreground)]" data-testid="product-price">
            {priceFrom && <span className="mr-1 text-xs font-medium text-[var(--muted-foreground)]">From</span>}₹{(product.price || 0).toLocaleString()}
          </span>
          {hasDiscount && (
            <span className="text-xs text-[var(--muted-foreground)] line-through">
              ₹{product.compareAtPrice!.toLocaleString()}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};
