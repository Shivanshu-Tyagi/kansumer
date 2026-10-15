import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProductById } from '../store/productsSlice';
import { addToCart } from '../store/cartSlice';
import { useWishlist } from '../hooks/useWishlist';
import { reviewsAPI } from '../services/api';
import { Star, ShoppingCart, Heart, Truck, RefreshCw, Package, MessageSquare, Sparkles, ChevronRight } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { ProductDetailSkeleton, ReviewListSkeleton } from '../components/Skeletons';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { toast } from 'sonner';
import { getImageUrl } from '../utils/imageHelper';
import { VerifiedSeal } from '../components/VerifiedSeal';
import { ProductCard } from '../components/ProductCard';
import { Reveal } from '../components/Reveal';
import { productsAPI } from '../services/api';

export const ProductDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { currentProduct: product, loading } = useSelector((state: RootState) => state.products);
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<any[]>([]);
  const [myReview, setMyReview] = useState<any>(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [related, setRelated] = useState<any[]>([]);
  const [activeImage, setActiveImage] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});

  useEffect(() => {
    setActiveImage(0);
    setSelected({});
    setQuantity(1);
    if (id) {
      dispatch(fetchProductById(id));
    }
  }, [dispatch, id]);

  const loadReviews = async () => {
    if (!id) return;
    setReviewsLoading(true);
    try {
      const response = await reviewsAPI.getByProduct(id);
      const { reviews: list, myReview: mine } = response.data.data;
      setReviews(list);
      setMyReview(mine);
      if (mine) setReviewForm({ rating: mine.rating, comment: mine.comment });
    } catch (error) {
      // A product page still works fine with no reviews shown
    } finally {
      setReviewsLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Real cross-sell: more products in the same category, same query the
  // listing page already uses — never a fabricated "recommended for you" list.
  useEffect(() => {
    if (!product?.category) return;
    productsAPI
      .getAll({ category: product.category, limit: 5 })
      .then((res: any) => {
        const list = (res.data?.data?.products || []).filter(
          (p: any) => (p._id || p.id) !== (product._id || product.id),
        );
        setRelated(list.slice(0, 4));
      })
      .catch(() => setRelated([]));
  }, [product?.category, product?._id, product?.id]);

  const handleSubmitReview = async () => {
    if (!id) return;
    if (!isAuthenticated) {
      toast.error('Please log in to write a review');
      navigate('/login');
      return;
    }
    if (!reviewForm.comment.trim()) {
      toast.error('Please write a comment for your review');
      return;
    }
    setSubmittingReview(true);
    try {
      await reviewsAPI.create(id, reviewForm);
      toast.success('Review submitted — it will appear once approved');
      await loadReviews();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!loading && !product) {
    return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center">
        <div className="text-center bg-white p-12 rounded-lg shadow-xl border border-[var(--border)] max-w-md">
          <div className="bg-red-50 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-6 text-red-500">
            <Package className="h-10 w-10" />
          </div>
          <h2 className="text-3xl font-bold text-[var(--foreground)] mb-4">Product not found</h2>
          <p className="text-[var(--muted-foreground)] mb-8 leading-relaxed">The product you are looking for might have been removed or is temporarily unavailable.</p>
          <Button onClick={() => navigate('/products')} className="w-full h-12 text-lg font-bold">Browse Other Products</Button>
        </div>
      </div>
    );
  }

  // Variants (size / colour ...): the shopper picks one value per option; the
  // matching variant then drives price, stock and what goes in the cart.
  const options: { name: string; values: string[] }[] = product?.options || [];
  const variants: any[] = product?.variants || [];
  const hasVariants = variants.length > 0;
  const chosenVariant = hasVariants && options.every((o) => selected[o.name])
    ? variants.find((v) => options.every((o) => v.optionValues?.[o.name] === selected[o.name]))
    : null;
  const missingOption = hasVariants && !chosenVariant ? options.find((o) => !selected[o.name]) : null;
  // A value is offered only if some in-stock variant still exists with it,
  // given what's already chosen for the other options
  const valueAvailable = (optionName: string, value: string) =>
    variants.some(
      (v) =>
        v.stock > 0 &&
        v.optionValues?.[optionName] === value &&
        options.every((o) => o.name === optionName || !selected[o.name] || v.optionValues?.[o.name] === selected[o.name]),
    );
  const unitStock = hasVariants ? (chosenVariant ? chosenVariant.stock : product?.stock) : product?.stock;
  const displayPrice = chosenVariant ? chosenVariant.price : product?.price;
  const pricesDiffer = hasVariants && variants.some((v) => v.price !== variants[0].price);
  const priceFrom = hasVariants && !chosenVariant && pricesDiffer;
  const cartLabel = missingOption ? `Select ${missingOption.name.toLowerCase()}` : 'Add to Basket';

  const handleAddToCart = async () => {
    if (!product) return;
    try {
      await dispatch(addToCart({ productId: product._id || product.id, quantity, variantId: chosenVariant?._id })).unwrap();
      toast.success('Added to cart successfully!');
    } catch (error: any) {
      const message = typeof error === 'string' ? error : '';
      if (message && !/authorized|token|login|expired/i.test(message)) {
        toast.error(message);
      } else {
        toast.error('Failed to add to cart. Try logging in first.');
        navigate('/login');
      }
    }
  };

  const galleryImages: string[] = product?.images?.length ? product.images : product?.image ? [product.image] : [];
  const inStock = !!product && (unitStock > 0 || (!hasVariants && product.inStock));
  const lowStock = !!product && unitStock > 0 && unitStock <= (product.lowStockThreshold || 10);
  const maxQty = unitStock > 0 ? unitStock : 99;
  const canBuy = inStock && !missingOption;

  const handleBuyNow = async () => {
    if (!product) return;
    try {
      await dispatch(addToCart({ productId: product._id || product.id, quantity, variantId: chosenVariant?._id })).unwrap();
      navigate('/checkout');
    } catch (error: any) {
      const message = typeof error === 'string' ? error : '';
      if (message && !/authorized|token|login|expired/i.test(message)) {
        toast.error(message);
      } else {
        toast.error('Please login to buy');
        navigate('/login');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--secondary)] pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading || !product ? (
          <ProductDetailSkeleton />
        ) : (
          <>
            {/* Product Info — deliberately not wrapped in the scroll-reveal
                motion wrapper: a `transform` on an ancestor of the sticky
                image column below can break `position: sticky` in some
                browsers, and this block is above the fold anyway so an
                entrance animation adds little. Grid columns keep the
                default `stretch` (no `items-start`) so the image column's
                cell is tall enough for its sticky child to actually have
                room to stick as the (usually much taller) info column
                scrolls past — the cell itself has no visible background,
                only the aspect-square image box does, so the extra height
                doesn't read as a dead white void the way it did before. */}
            <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
              <Link to="/" className="hover:text-[var(--foreground)]">Home</Link>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--border)]" />
              <Link to="/products" className="hover:text-[var(--foreground)]">Products</Link>
              {product.category && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--border)]" />
                  <Link to={`/products?category=${encodeURIComponent(product.category)}`} className="hover:text-[var(--foreground)]">{product.category}</Link>
                </>
              )}
            </nav>

            <div className="mb-16 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
              {/* Gallery — every image the seller uploaded, not just the first */}
              <div className="lg:sticky lg:top-24 lg:self-start lg:max-w-[540px]">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[var(--card)]">
                  <ImageWithFallback
                    src={getImageUrl(galleryImages[activeImage] || product.image)}
                    alt={product.title || product.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                {galleryImages.length > 1 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {galleryImages.map((img: string, i: number) => (
                      <button
                        key={img + i}
                        type="button"
                        onClick={() => setActiveImage(i)}
                        aria-label={`Show image ${i + 1}`}
                        aria-current={i === activeImage}
                        className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${i === activeImage ? 'border-[var(--accent)]' : 'border-transparent hover:border-[var(--border)]'}`}
                      >
                        <ImageWithFallback src={getImageUrl(img)} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details */}
              <div>
                {product.brand?.name && (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Link
                      to={`/brands/${product.brand.slug}`}
                      className="text-sm font-semibold text-[var(--accent)] hover:text-[var(--primary-hover)]"
                    >
                      {product.brand.name}
                    </Link>
                    {product.brand.verificationStatus === 'verified' && <VerifiedSeal />}
                    {product.brand.isCurated && (
                      <span
                        title="Curated pick — chosen by our editorial team"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--brass)]/25 bg-[var(--brass)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--brass)]"
                      >
                        <Sparkles className="h-3 w-3" /> Curated
                      </span>
                    )}
                  </div>
                )}

                <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[var(--foreground)] md:text-4xl">{product.title || product.name}</h1>

                <div className="mt-3 flex items-center gap-3 text-sm">
                  {product.reviewCount > 0 ? (
                    <>
                      <span className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-[var(--brass)] text-[var(--brass)]" />
                        <span className="font-semibold text-[var(--foreground)]">{Number(product.rating).toFixed(1)}</span>
                      </span>
                      <a href="#reviews" className="text-[var(--muted-foreground)] underline-offset-2 hover:text-[var(--accent)] hover:underline">
                        {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}
                      </a>
                    </>
                  ) : (
                    <a href="#reviews" className="text-[var(--muted-foreground)] hover:text-[var(--accent)]">No reviews yet</a>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-baseline gap-3">
                  {priceFrom && <span className="text-sm font-medium text-[var(--muted-foreground)]">From</span>}
                  <span className="text-3xl font-bold text-[var(--foreground)] md:text-4xl">₹{(displayPrice || 0).toLocaleString()}</span>
                  {!priceFrom && product.compareAtPrice > displayPrice && (
                    <>
                      <span className="text-lg text-[var(--muted-foreground)] line-through">₹{product.compareAtPrice.toLocaleString()}</span>
                      <span className="rounded-md bg-[var(--success)] px-2 py-1 text-xs font-semibold text-white">
                        {Math.round(((product.compareAtPrice - displayPrice) / product.compareAtPrice) * 100)}% off
                      </span>
                    </>
                  )}
                </div>

                <p className={`mt-4 flex items-center gap-2 text-sm font-semibold ${inStock ? (lowStock ? 'text-[var(--warning)]' : 'text-[var(--success)]') : 'text-[var(--destructive)]'}`}>
                  <span className={`h-2 w-2 rounded-full ${inStock ? (lowStock ? 'bg-[var(--warning)]' : 'bg-[var(--success)]') : 'bg-[var(--destructive)]'}`} />
                  {!inStock ? 'Out of stock' : lowStock ? `Only ${unitStock} left` : 'In stock'}
                </p>

                {hasVariants && (
                  <div className="mt-6 space-y-4">
                    {options.map((option) => (
                      <div key={option.name}>
                        <p className="mb-2 text-sm font-semibold text-[var(--foreground)]">
                          {option.name}
                          {selected[option.name] && <span className="ml-1.5 font-normal text-[var(--muted-foreground)]">{selected[option.name]}</span>}
                        </p>
                        <div className="flex flex-wrap gap-2" role="group" aria-label={option.name}>
                          {option.values.map((value) => {
                            const isSelected = selected[option.name] === value;
                            const available = valueAvailable(option.name, value);
                            return (
                              <button
                                key={value}
                                type="button"
                                disabled={!available && !isSelected}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelected({ ...selected, [option.name]: isSelected ? '' : value });
                                  setQuantity(1);
                                }}
                                className={`h-11 min-w-[2.75rem] rounded-lg border px-4 text-sm font-medium transition-colors ${
                                  isSelected
                                    ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
                                    : available
                                      ? 'border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[var(--foreground)]/40'
                                      : 'cursor-not-allowed border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)] line-through opacity-60'
                                }`}
                              >
                                {value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {product.shortDescription && (
                  <p className="mt-5 text-base leading-relaxed text-[var(--foreground)]/80">{product.shortDescription}</p>
                )}

                {product.isEditorsPick && product.editorsNote && (
                  <div className="mt-6 rounded-lg border border-amber-100 bg-amber-50/60 p-5">
                    <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                      <Sparkles className="h-4 w-4" /> Why We Like It
                    </p>
                    <p className="leading-relaxed text-amber-900">{product.editorsNote}</p>
                  </div>
                )}

                {/* Quantity + actions */}
                <div className="mt-7 flex items-center gap-3">
                  <div className="flex w-fit items-center rounded-lg border border-[var(--border)] bg-white">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      aria-label="Decrease quantity"
                      className="h-12 w-10 text-xl text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-l-lg"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-semibold text-[var(--foreground)]" aria-live="polite">{quantity}</span>
                    <button
                      onClick={() => setQuantity(Math.min(maxQty, quantity + 1))}
                      aria-label="Increase quantity"
                      disabled={quantity >= maxQty}
                      className="h-12 w-10 text-xl text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-r-lg disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <Button
                    onClick={handleAddToCart}
                    className="h-12 min-w-0 flex-1 bg-[var(--primary)] text-base font-semibold text-white hover:bg-[var(--primary-hover)]"
                    disabled={!canBuy}
                  >
                    <ShoppingCart className="mr-2 h-5 w-5" />
                    {cartLabel}
                  </Button>
                  <button
                    onClick={() => toggleWishlist(product._id || product.id, product.title || product.name)}
                    aria-label={isWishlisted(product._id || product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
                    className={`flex h-12 w-12 items-center justify-center rounded-lg border transition-colors ${
                      isWishlisted(product._id || product.id)
                        ? 'border-red-200 bg-red-50 text-red-500'
                        : 'border-[var(--border)] bg-white text-[var(--muted-foreground)] hover:border-red-200 hover:text-red-400'
                    }`}
                  >
                    <Heart className={`h-5 w-5 ${isWishlisted(product._id || product.id) ? 'fill-current' : ''}`} />
                  </button>
                </div>
                <Button
                  onClick={handleBuyNow}
                  variant="outline"
                  className="mt-3 h-12 w-full border-2 border-[var(--primary)] bg-transparent text-base font-semibold text-[var(--primary)] hover:bg-[var(--accent-tint)]"
                  disabled={!canBuy}
                >
                  Buy Now
                </Button>

                {/* Only claims backed by real data — no delivery-estimate or
                    warranty system exists in this app. */}
                <ul className="mt-6 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-white text-sm">
                  <li className="flex items-start gap-3 p-4">
                    <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">Ships from {product.brand?.name || 'the seller'}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">{product.dispatchTimeDays === 0 ? 'Dispatched the same day' : `Dispatched within ${product.dispatchTimeDays ?? 2} day${(product.dispatchTimeDays ?? 2) === 1 ? '' : 's'}`} · Pay on delivery</p>
                    </div>
                  </li>
                  {product.sellerFreeDeliveryAbove ? (
                    <li className="flex items-start gap-3 p-4">
                      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">Free delivery on ₹{Number(product.sellerFreeDeliveryAbove).toLocaleString('en-IN')}+</p>
                        <p className="text-xs text-[var(--muted-foreground)]">On this seller's items in your order</p>
                      </div>
                    </li>
                  ) : null}
                  {product.returnWindowDays === 0 ? (
                    <li className="flex items-start gap-3 p-4">
                      <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-[var(--muted-foreground)]" />
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">Not returnable</p>
                        <p className="text-xs text-[var(--muted-foreground)]">The seller doesn't accept returns on this product</p>
                      </div>
                    </li>
                  ) : null}
                  {product.returnWindowDays ? (
                    <li className="flex items-start gap-3 p-4">
                      <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">Easy returns</p>
                        <p className="text-xs text-[var(--muted-foreground)]">Within {product.returnWindowDays} days of delivery</p>
                      </div>
                    </li>
                  ) : null}
                </ul>

                {(product.longDescription || product.description) && (
                  <div className="mt-8">
                    <h2 className="mb-2 text-base font-semibold text-[var(--foreground)]">Description</h2>
                    <p className="whitespace-pre-line leading-relaxed text-[var(--foreground)]/75">{product.longDescription || product.description}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Reviews */}
            <Reveal as="div" id="reviews" className="bg-white rounded-lg border border-[var(--border)] p-8 md:p-10 shadow-sm scroll-mt-24">
              <h2 className="text-2xl font-bold text-[var(--foreground)] mb-8">Customer Reviews</h2>

              {isAuthenticated ? (
                <div className="mb-10 pb-10 border-b border-[var(--border)]">
                  <h3 className="text-sm font-bold text-[var(--muted-foreground)] uppercase tracking-widest mb-4">
                    {myReview ? 'Update your review' : 'Write a review'}
                  </h3>
                  {myReview && myReview.status !== 'approved' && (
                    <p className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4 inline-block">
                      Your review is {myReview.status} — {myReview.status === 'pending' ? 'not yet visible to other customers' : 'not shown publicly'}
                    </p>
                  )}
                  <div className="flex items-center gap-1 mb-4">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button key={star} onClick={() => setReviewForm((f) => ({ ...f, rating: star }))} type="button">
                        <Star
                          className={`h-7 w-7 transition-colors ${
                            star <= reviewForm.rating ? 'fill-[var(--brass)] text-[var(--brass)]' : 'text-[var(--border)] hover:text-[var(--brass)]/40'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                    placeholder="Share your experience with this product..."
                    className="mb-4 min-h-24"
                  />
                  <Button onClick={handleSubmitReview} disabled={submittingReview} className="font-bold">
                    {submittingReview ? 'Submitting...' : myReview ? 'Update Review' : 'Submit Review'}
                  </Button>
                  <p className="text-xs text-[var(--muted-foreground)] mt-3">
                    Only customers who've received a delivered order for this product can leave a review.
                  </p>
                </div>
              ) : (
                <div className="mb-10 pb-10 border-b border-[var(--border)]">
                  <Link to="/login" className="text-[var(--accent)] font-bold hover:underline">Log in</Link>
                  <span className="text-[var(--muted-foreground)]"> to write a review.</span>
                </div>
              )}

              {reviewsLoading ? (
                <ReviewListSkeleton />
              ) : reviews.length === 0 ? (
                <div className="text-center py-12 text-[var(--muted-foreground)]">
                  <MessageSquare className="h-10 w-10 mx-auto mb-3 text-[var(--border)]" />
                  <p className="font-medium">No reviews yet for this product.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {reviews.map((review) => (
                    <div key={review._id} className="border-b border-[var(--secondary)] last:border-0 pb-6 last:pb-0">
                      <div className="flex items-center justify-between mb-2">
                        <p className="font-bold text-[var(--foreground)]">{review.user?.name || 'Anonymous'}</p>
                        <span className="text-xs text-[var(--muted-foreground)]">{new Date(review.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-0.5 mb-2">
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} className={`h-3.5 w-3.5 ${i < review.rating ? 'fill-[var(--brass)] text-[var(--brass)]' : 'text-[var(--border)]'}`} />
                        ))}
                      </div>
                      <p className="text-[var(--muted-foreground)] leading-relaxed">{review.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </Reveal>

            {/* Related products — real query, same category, current product excluded */}
            {related.length > 0 && (
              <Reveal className="mt-16">
                <h2 className="font-display text-2xl text-[var(--foreground)] mb-6">More in {product.category}</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                  {related.map((p) => (
                    <ProductCard key={p._id || p.id} product={p} />
                  ))}
                </div>
              </Reveal>
            )}
          </>
        )}
      </div>

      {/* Sticky mobile add-to-cart bar — sits above the bottom tab bar */}
      {product && (
        <div className="md:hidden fixed bottom-16 left-0 right-0 z-30 bg-[var(--card)] border-t border-[var(--border)] px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-lg font-semibold text-[var(--foreground)] truncate">{priceFrom && <span className="mr-1 text-xs font-medium text-[var(--muted-foreground)]">From</span>}₹{(displayPrice || 0).toLocaleString()}</p>
          </div>
          <Button
            onClick={handleAddToCart}
            className="h-11 px-6 bg-[var(--primary)] text-[var(--primary-foreground)] font-bold"
            disabled={!canBuy}
          >
            <ShoppingCart className="h-4 w-4 mr-2" /> {cartLabel}
          </Button>
        </div>
      )}
    </div>
  );
};

// Helper components
const Badge = ({ children, className }) => (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${className}`}>
        {children}
    </span>
);
