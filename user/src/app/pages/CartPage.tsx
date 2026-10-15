import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchCart, updateCartItem, removeFromCart, clearCart } from '../store/cartSlice';
import { Trash2, Plus, Minus, ShoppingBag, ArrowRight, Truck, Wallet, Store } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { toast } from 'sonner';
import { getImageUrl } from '../utils/imageHelper';
import { useShippingQuote } from '../hooks/useShippingQuote';

export const CartPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items, loading, total, error } = useSelector((state: RootState) => state.cart);
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchCart());
    }
  }, [dispatch, isAuthenticated]);

  // Must match orderService.createOrder's real pricing exactly (backend
  // services/orderService.js: `cart.totalAmount > 499 ? 0 : 50`, no tax
  // line) — this used to show a ₹1000 threshold and a fabricated 12% "GST"
  // charge that the backend never actually applied, so the total shown
  // here didn't match what the order was actually charged.
  const subtotal = total;
  const quote = useShippingQuote(subtotal, items.length);
  const shipping = quote.cost;
  const finalTotal = subtotal + shipping;

  const handleUpdateQuantity = async (itemId: string, quantity: number) => {
    if (quantity < 1) return;
    try {
      await dispatch(updateCartItem({ itemId, quantity })).unwrap();
    } catch (err) {
      toast.error('Failed to update quantity');
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    try {
      await dispatch(removeFromCart(itemId)).unwrap();
      toast.success('Item removed from cart');
    } catch (err) {
      toast.error('Failed to remove item');
    }
  };

  const handleClearCart = async () => {
    try {
      await dispatch(clearCart()).unwrap();
      toast.success('Cart cleared');
    } catch (err) {
      toast.error('Failed to clear cart');
    }
  };

  // This is a multi-brand marketplace — one order can span several brands,
  // each fulfilled independently on the backend (see backend/models/
  // SellerOrder.js). Grouping by brand here just makes that visible to the
  // customer; it doesn't change any totals or checkout logic, which still
  // use the flat item list and the real backend-computed totals untouched.
  const groupedByBrand = items.reduce((groups: Record<string, { brand: any; items: typeof items }>, item: any) => {
    const brand = item.productId?.brand;
    const key = brand?._id || 'unknown';
    if (!groups[key]) groups[key] = { brand, items: [] };
    groups[key].items.push(item);
    return groups;
  }, {});
  const brandGroups = Object.values(groupedByBrand);

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center p-4">
        <div className="text-center bg-white p-12 rounded-lg shadow-2xl shadow-[var(--accent)]/5 border border-[var(--border)] max-w-lg w-full">
          <div className="bg-red-50 h-32 w-32 rounded-full flex items-center justify-center mx-auto mb-8 text-red-500">
            <ShoppingBag className="h-16 w-16" />
          </div>
          <h2 className="text-4xl font-bold text-[var(--foreground)] mb-4">Something went wrong</h2>
          <p className="text-[var(--muted-foreground)] mb-10 text-lg leading-relaxed">We couldn't load your basket. Please try again.</p>
          <Button
            onClick={() => dispatch(fetchCart())}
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
          <div className="bg-[var(--accent-tint)] h-32 w-32 rounded-full flex items-center justify-center mx-auto mb-8 text-[var(--accent)] relative">
             <ShoppingBag className="h-16 w-16" />
             <div className="absolute top-0 right-0 h-8 w-8 bg-[var(--foreground)] rounded-full border-4 border-white flex items-center justify-center text-white text-xs font-bold">0</div>
          </div>
          <h2 className="text-4xl font-bold text-[var(--foreground)] mb-4">Your basket is empty</h2>
          <p className="text-[var(--muted-foreground)] mb-10 text-lg leading-relaxed">Looks like you haven't added anything to your cart yet. Let's find some amazing products for you!</p>
          <Button
            onClick={() => navigate('/products')}
            className="w-full h-16 text-xl font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg shadow-xl shadow-[var(--accent)]/20"
          >
            Start Shopping
            <ArrowRight className="ml-3 h-6 w-6" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--secondary)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <h1 className="font-display text-4xl md:text-5xl text-[var(--foreground)] tracking-tight">Shopping Basket</h1>
            <p className="text-[var(--muted-foreground)] mt-2 font-medium"><span className="text-[var(--accent)] font-bold">{items.length} {items.length === 1 ? 'item' : 'items'}</span> in your basket</p>
          </div>
          <button
            onClick={handleClearCart}
            className="flex items-center gap-2 text-red-500 hover:text-red-600 font-bold bg-white px-5 py-2.5 rounded-xl border border-red-50 hover:bg-red-50 transition-all text-sm w-fit"
          >
            <Trash2 className="h-4 w-4" />
            Clear All
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
          {/* Cart Items — grouped by brand so it's clear an order can span
              several independently-fulfilled sellers (see backend/models/
              SellerOrder.js). Grouping is purely visual: totals below still
              come from the flat item list and the real backend calculation,
              untouched. */}
          <div className="lg:col-span-2 space-y-8">
            {brandGroups.map((group: any) => (
              <div key={group.brand?._id || 'unknown'}>
                <div className="flex items-center gap-2.5 mb-4 px-1">
                  <Store className="h-4 w-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                  {group.brand?.slug ? (
                    <Link to={`/brands/${group.brand.slug}`} className="text-sm font-bold text-[var(--primary-hover)] hover:text-[var(--accent)] transition-colors">
                      {group.brand.name}
                    </Link>
                  ) : (
                    <span className="text-sm font-bold text-[var(--primary-hover)]">{group.brand?.name || 'Marketplace item'}</span>
                  )}
                </div>
                <div className="space-y-6">
                  {group.items.map((item: any) => {
                    const itemTitle = item.title || item.productId?.title || 'Product';
                    const itemImage = item.image || item.productId?.images?.[0];
                    return (
                    <div
                      key={item._id || item.id}
                      className="bg-white rounded-lg border border-[var(--border)] p-6 md:p-8 flex flex-col sm:flex-row gap-8 shadow-sm hover:shadow-xl hover:shadow-sm transition-all group"
                    >
                      {/* Product Image */}
                      <div className="w-full sm:w-36 aspect-[4/5] sm:aspect-auto sm:h-44 bg-[var(--secondary)] rounded-lg overflow-hidden flex-shrink-0">
                        <ImageWithFallback
                          src={getImageUrl(itemImage)}
                          alt={itemTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      {/* Product Info */}
                      <div className="flex-1 flex flex-col">
                        <div className="flex justify-between items-start gap-4 mb-4">
                          <div className="flex-1">
                              <Link
                                  to={`/product/${item.productId?._id || item.productId}`}
                                  className="text-xl font-bold text-[var(--foreground)] hover:text-[var(--accent)] transition-colors line-clamp-2"
                              >
                                  {itemTitle}
                              </Link>
                              {item.variantLabel && <p className="mt-1.5 text-sm font-medium text-[var(--foreground)]/80">{item.variantLabel}</p>}
                              <p className="text-[var(--muted-foreground)] font-bold text-xs uppercase tracking-widest mt-2">{item.category || item.productId?.category || ''}</p>
                          </div>
                          <p className="text-2xl font-bold text-[var(--foreground)]">
                            ₹{item.price.toLocaleString()}
                          </p>
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-4">
                          {/* Quantity Controls */}
                          <div className="flex items-center gap-3 bg-[var(--secondary)] p-1 rounded-lg border border-[var(--border)]">
                            <button
                              onClick={() => handleUpdateQuantity(item._id || item.id, item.quantity - 1)}
                              className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center hover:bg-[var(--primary)] hover:text-white transition-all disabled:opacity-50 disabled:hover:bg-white disabled:hover:text-[var(--muted-foreground)]"
                              disabled={item.quantity <= 1 || loading}
                              aria-label={`Decrease quantity of ${itemTitle}`}
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-10 text-center font-bold text-[var(--foreground)]" aria-live="polite">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => handleUpdateQuantity(item._id || item.id, item.quantity + 1)}
                              className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center hover:bg-[var(--primary)] hover:text-white transition-all disabled:opacity-50"
                              disabled={loading}
                              aria-label={`Increase quantity of ${itemTitle}`}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Remove Button */}
                          <button
                            onClick={() => handleRemoveItem(item._id || item.id)}
                            className="text-[var(--muted-foreground)] hover:text-red-500 p-3 bg-[var(--secondary)] hover:bg-red-50 border border-transparent hover:border-red-100 rounded-lg transition-all"
                            aria-label={`Remove ${itemTitle} from cart`}
                          >
                            <Trash2 className="h-6 w-6" />
                          </button>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Only claims the app can back up: COD is the only payment
                method and the free-shipping threshold is the real rule. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="flex items-center gap-4 bg-white p-5 rounded-xl border border-[var(--border)]">
                    <div className="bg-[var(--accent-tint)] p-3 rounded-lg text-[var(--accent)]"><Wallet className="h-5 w-5" /></div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">Pay on delivery <span className="block text-xs font-normal text-[var(--muted-foreground)]">Nothing to pay right now</span></p>
                </div>
                <div className="flex items-center gap-4 bg-white p-5 rounded-xl border border-[var(--border)]">
                    <div className="bg-[var(--accent-tint)] p-3 rounded-lg text-[var(--accent)]"><Truck className="h-5 w-5" /></div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">Free shipping over ₹{quote.freeAbove}, or on the seller's own minimum</p>
                </div>
            </div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg border border-[var(--border)] p-10 sticky top-24 shadow-sm">
              <h2 className="text-2xl font-bold text-[var(--foreground)] mb-8 pb-4 border-b border-[var(--secondary)] uppercase tracking-tight">Order Summary</h2>

              <div className="space-y-5 mb-10">
                <div className="flex justify-between items-center">
                  <span className="text-[var(--muted-foreground)] font-bold uppercase tracking-widest text-xs">Subtotal</span>
                  <span className="font-bold text-[var(--foreground)]">₹{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--muted-foreground)] font-bold uppercase tracking-widest text-xs">Shipping Fees</span>
                  <span>
                    {shipping === 0 ? (
                      <span className="text-green-600 font-bold">FREE</span>
                    ) : (
                      <span className="font-bold">₹{shipping.toLocaleString()}</span>
                    )}
                  </span>
                </div>
                <div className="pt-6 border-t-2 border-dashed border-[var(--border)] mt-6">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--foreground)] font-bold text-lg">Order Total</span>
                    <span className="text-3xl font-bold text-[var(--accent)]">₹{finalTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {shipping > 0 && (
                <div className="bg-[var(--accent-tint)] border border-[var(--accent-tint)] p-5 rounded-lg mb-8 flex items-start gap-4">
                    <div className="bg-white p-2 rounded-xl text-[var(--accent)]"><Truck className="h-5 w-5" /></div>
                    <p className="text-xs font-bold text-[var(--primary-hover)] leading-relaxed uppercase tracking-wider">
                      Add ₹{Math.ceil(quote.amountToFree).toLocaleString()} more to qualify for <span className="underline decoration-2">free shipping</span>
                    </p>
                </div>
              )}

              <Button
                onClick={() => navigate('/checkout')}
                className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all mb-4"
              >
                Checkout Now
                <ArrowRight className="h-6 w-6 ml-3" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
