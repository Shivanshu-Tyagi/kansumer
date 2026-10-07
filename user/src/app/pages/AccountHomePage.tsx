import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOrders } from '../store/ordersSlice';
import { fetchMyComplaints } from '../store/complaintsSlice';
import { fetchMyReturns } from '../store/returnsSlice';
import { fetchWishlist } from '../store/wishlistSlice';
import { addToCart } from '../store/cartSlice';
import {
  Package, Truck, CheckCircle, MapPin, RotateCcw, MessageSquare, ArrowRight,
  Heart, RefreshCw, AlertTriangle, User,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { getImageUrl } from '../utils/imageHelper';
import { toast } from 'sonner';

// Plain-language framing for the primary order card — mirrors the language
// OrderTrackingPage/OrderHistoryPage already use, just centralized here.
const STATUS_COPY: Record<string, string> = {
  pending: 'Your order has been placed',
  processing: 'Your order is being prepared',
  shipped: 'Your order has shipped',
  in_transit: 'Your order is on the way',
  out_for_delivery: 'Arriving today',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  rto: 'Returned to origin',
  failed_delivery: 'Delivery attempt failed',
};
const IN_FLIGHT = ['pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery'];

export const AccountHomePage = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { orders, loading: ordersLoading } = useSelector((state: RootState) => state.orders);
  const { items: complaints } = useSelector((state: RootState) => state.complaints);
  const { items: returns } = useSelector((state: RootState) => state.returns);
  const { items: wishlistItems } = useSelector((state: RootState) => state.wishlist);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    dispatch(fetchOrders());
    dispatch(fetchMyComplaints());
    dispatch(fetchMyReturns());
    dispatch(fetchWishlist());
  }, [dispatch, isAuthenticated, navigate]);

  // The one order worth showing: whichever is still actively moving, else
  // the most recently delivered one, else just the most recent order —
  // orders already arrive newest-first from the backend.
  const primaryOrder = useMemo(() => {
    if (!orders.length) return null;
    return (
      (orders as any[]).find((o) => IN_FLIGHT.includes(o.orderStatus)) ||
      (orders as any[]).find((o) => o.orderStatus === 'delivered') ||
      orders[0]
    );
  }, [orders]);

  // "Needs your attention" is derived from real signal, not a fabricated
  // notification: a non-resolved complaint whose most recent message wasn't
  // written by the customer means the seller/admin is waiting on nothing —
  // it's the customer who hasn't seen/answered it yet.
  const attentionComplaint = useMemo(() => {
    return (
      (complaints as any[]).find((c) => {
        if (c.status === 'resolved') return false;
        const last = c.messages?.[c.messages.length - 1];
        return last && last.authorType !== 'customer';
      }) || null
    );
  }, [complaints]);

  const attentionReturn = useMemo(() => {
    if (attentionComplaint) return null;
    return (returns as any[]).find((r) => r.isOverdue) || null;
  }, [returns, attentionComplaint]);

  const handleBuyAgain = async (order: any) => {
    setReordering(true);
    let added = 0;
    const failed: string[] = [];
    for (const item of order.items || []) {
      try {
        await dispatch(addToCart({ productId: item.productId, quantity: item.quantity, variantId: item.variantId })).unwrap();
        added++;
      } catch {
        failed.push(item.productTitle || 'An item');
      }
    }
    setReordering(false);
    if (added > 0) {
      toast.success(`${added} item${added > 1 ? 's' : ''} added to your cart`);
      navigate('/cart');
    }
    if (failed.length > 0) {
      toast.error(`${failed.join(', ')} ${failed.length > 1 ? 'are' : 'is'} no longer available`);
    }
  };

  const firstName = (user?.name || '').split(' ')[0] || 'there';
  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <p className="text-[var(--muted-foreground)] font-medium mb-1">{greeting}, {firstName}</p>
        <h1 className="font-display text-3xl md:text-4xl text-[var(--foreground)] tracking-tight mb-10">Here's where things stand</h1>

        {ordersLoading && !orders.length ? (
          <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm animate-pulse h-40" />
        ) : primaryOrder ? (
          <div className="bg-white rounded-lg border border-[var(--border)] p-8 shadow-sm mb-4">
            <div className="flex items-start justify-between gap-4 mb-2">
              <div>
                <p className="font-mono text-xs text-[var(--muted-foreground)] mb-1">ORDER #{primaryOrder.orderNumber}</p>
                <h2 className="text-xl font-bold text-[var(--foreground)]">{STATUS_COPY[primaryOrder.orderStatus] || primaryOrder.orderStatus}</h2>
              </div>
              <div className="h-11 w-11 rounded-lg bg-[var(--accent-tint)] flex items-center justify-center text-[var(--accent)] shrink-0">
                {primaryOrder.orderStatus === 'delivered' ? <CheckCircle className="h-5 w-5" /> : primaryOrder.orderStatus === 'out_for_delivery' || primaryOrder.orderStatus === 'in_transit' ? <Truck className="h-5 w-5" /> : <Package className="h-5 w-5" />}
              </div>
            </div>
            <p className="text-sm text-[var(--muted-foreground)] font-medium mb-6">
              {primaryOrder.items?.length || 0} item{(primaryOrder.items?.length || 0) !== 1 ? 's' : ''} · ₹{(primaryOrder.finalAmount || 0).toLocaleString()}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to={`/track-order/${primaryOrder._id}`}>
                <Button className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] font-bold">
                  {primaryOrder.orderStatus === 'delivered' ? 'View order' : 'Track order'} <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
              {primaryOrder.orderStatus === 'delivered' && (
                <Button
                  variant="outline"
                  disabled={reordering}
                  onClick={() => handleBuyAgain(primaryOrder)}
                  className="font-bold gap-2"
                >
                  <RefreshCw className="h-4 w-4" /> Buy again
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm mb-4 text-center">
            <Package className="h-10 w-10 text-[var(--border)] mx-auto mb-4" />
            <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">No orders yet</h2>
            <p className="text-[var(--muted-foreground)] mb-6">When you place your first order, you'll see it here.</p>
            <Link to="/products">
              <Button className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] font-bold">Start shopping</Button>
            </Link>
          </div>
        )}

        {(attentionComplaint || attentionReturn) && (
          <div className="bg-white rounded-lg border-2 border-[var(--warning)]/40 p-6 shadow-sm mb-8 flex items-start gap-4">
            <div className="h-10 w-10 rounded-lg bg-[var(--warning)]/10 flex items-center justify-center text-[var(--warning)] shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--warning)] mb-1">Needs your attention</p>
              {attentionComplaint ? (
                <>
                  <p className="text-sm text-[var(--foreground)] font-medium mb-2">There's a new reply on your complaint for order #{attentionComplaint.order?.orderNumber}</p>
                  <Link to={`/complaints/${attentionComplaint._id}`} className="text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)] inline-flex items-center gap-1">
                    Read reply <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-sm text-[var(--foreground)] font-medium mb-2">Your return for order #{attentionReturn.order?.orderNumber} is taking longer than usual</p>
                  <Link to={`/returns/${attentionReturn._id}`} className="text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)] inline-flex items-center gap-1">
                    View return <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-10">
          <Link to="/orders" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><Package className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Order history</span>
          </Link>
          <Link to="/profile?tab=addresses" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><MapPin className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Addresses</span>
          </Link>
          <Link to="/returns" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><RotateCcw className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Returns</span>
          </Link>
          <Link to="/complaints" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><MessageSquare className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Help</span>
          </Link>
          <Link to="/wishlist" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><Heart className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Wishlist</span>
          </Link>
          <Link to="/profile" className="bg-white rounded-lg border border-[var(--border)] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center text-[var(--foreground)]"><User className="h-4 w-4" /></div>
            <span className="text-xs font-bold text-[var(--foreground)]">Profile</span>
          </Link>
        </div>

        {wishlistItems.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[var(--foreground)]">From your wishlist</h2>
              <Link to="/wishlist" className="text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)]">View all →</Link>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {wishlistItems.slice(0, 4).map((item: any) => {
                const product = item.productId;
                if (!product) return null;
                return (
                  <Link
                    key={product._id}
                    to={`/product/${product._id}`}
                    className="shrink-0 w-24 bg-white rounded-lg border border-[var(--border)] p-2 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="w-full aspect-square bg-[var(--secondary)] rounded-md overflow-hidden mb-1.5">
                      <img src={getImageUrl(product.images?.[0])} alt={product.title} className="w-full h-full object-contain" />
                    </div>
                    <p className="text-[11px] font-bold text-[var(--foreground)] line-clamp-2 leading-tight">{product.title}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
