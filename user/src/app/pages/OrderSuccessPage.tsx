import { useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOrderById } from '../store/ordersSlice';
import { CheckCircle, Package, Home, ArrowRight, Mail, MessageCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { getImageUrl } from '../utils/imageHelper';

/**
 * Order confirmation — fetches the real just-created order (rather than
 * relying only on router state, which is gone on a refresh/direct visit)
 * so this page can show what real confirmation-page UX research calls for:
 * an itemized summary, payment method + amount actually owed, shipping
 * address, and a note that a confirmation email was sent — not just a
 * success message and an order number.
 */
export const OrderSuccessPage = () => {
  const { orderId } = useParams();
  const dispatch = useDispatch<AppDispatch>();
  const { currentOrder: order, loading } = useSelector((state: RootState) => state.orders);

  useEffect(() => {
    if (orderId) dispatch(fetchOrderById(orderId));
  }, [dispatch, orderId]);

  const isCurrentOrder = order && (order._id === orderId);
  const orderNumber = isCurrentOrder ? order.orderNumber : orderId?.slice(-8).toUpperCase();

  return (
    <div className="min-h-screen bg-[var(--secondary)] py-12 px-4">
      <div className="max-w-xl mx-auto">
        <div className="bg-white rounded-lg border border-[var(--border)] p-10 md:p-12 text-center shadow-sm">
          <div className="w-20 h-20 bg-[var(--success)]/10 rounded-full flex items-center justify-center mx-auto mb-8">
            <CheckCircle className="h-10 w-10 text-[var(--success)]" />
          </div>

          <h1 className="font-display text-3xl text-[var(--foreground)] mb-3 tracking-tight">Order placed</h1>
          <p className="text-[var(--muted-foreground)] mb-2 font-medium font-mono">#{orderNumber}</p>
          <p className="text-[var(--muted-foreground)] mb-8 flex items-center justify-center gap-1.5 text-sm">
            <Mail className="h-3.5 w-3.5" />
            A confirmation has been sent to your email
          </p>

          {!isCurrentOrder || loading ? (
            <div className="animate-pulse space-y-3 mb-8">
              <div className="h-16 bg-[var(--secondary)] rounded-lg" />
              <div className="h-16 bg-[var(--secondary)] rounded-lg" />
            </div>
          ) : (
            <div className="text-left border border-[var(--border)] rounded-lg divide-y divide-[var(--border)] mb-8">
              {/* Itemized summary */}
              <div className="p-5 flex flex-col gap-3">
                {order.items?.map((item: any, idx: number) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-md border border-[var(--border)] bg-[var(--secondary)] p-1 flex items-center justify-center shrink-0">
                      <img src={getImageUrl(item.productImage)} alt="" className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--foreground)] truncate">{item.productTitle}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">{item.variantLabel ? `${item.variantLabel} · ` : ''}Qty {item.quantity}</p>
                    </div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">₹{item.total?.toLocaleString()}</p>
                  </div>
                ))}
              </div>

              {/* Payment */}
              <div className="p-5">
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--muted-foreground)]">Total</span>
                  <span className="font-bold text-[var(--foreground)]">₹{order.finalAmount?.toLocaleString()}</span>
                </div>
                <p className="text-xs text-[var(--muted-foreground)] mt-2">
                  {order.paymentMethod === 'cod'
                    ? `Cash on Delivery — you'll pay ₹${order.finalAmount?.toLocaleString()} when your order arrives.`
                    : `Paid via ${order.paymentMethod}`}
                </p>
              </div>

              {/* Delivery address */}
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5">Delivering to</p>
                <p className="text-sm text-[var(--foreground)] leading-relaxed">
                  {order.shippingAddress?.name}<br />
                  {order.shippingAddress?.street}, {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.zipCode}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link to={`/orders/${orderId}`} className="block">
              <Button className="w-full h-13 font-semibold rounded-md">
                <Package className="h-4 w-4 mr-2" />
                Track order
              </Button>
            </Link>
            <Link to="/orders" className="block">
              <Button variant="outline" className="w-full h-13 font-semibold rounded-md">
                View all orders
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>

          <div className="flex items-center justify-center gap-5 mt-6 text-sm font-semibold">
            <Link to="/" className="inline-flex items-center gap-1.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
              <Home className="h-4 w-4" />
              Continue shopping
            </Link>
            <Link to="/complaints" className="inline-flex items-center gap-1.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
              <MessageCircle className="h-4 w-4" />
              Need help?
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
