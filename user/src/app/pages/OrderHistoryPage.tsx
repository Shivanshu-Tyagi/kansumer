import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOrders, cancelOrder, returnOrder } from '../store/ordersSlice';
import { Package, ArrowRight, XCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { OrderListSkeleton } from '../components/Skeletons';
import { OrderActionModal } from '../components/OrderActionModal';
import { OrderStatusMarker } from '../components/OrderStatusMarker';
import { getImageUrl } from '../utils/imageHelper';
import { activeReturnCase } from '../utils/returnStatus';
import { toast } from 'sonner';

/** Orders — a log, not a card grid: every order is a single scannable row (thumbnail, status marker, total, one contextual action), matching how frequently a customer actually needs to act on order status per real self-service UX research. */
export const OrderHistoryPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { orders, loading, error } = useSelector((state: RootState) => state.orders);

  const [activeModal, setActiveModal] = useState<{ type: 'cancel' | 'return', orderId: string } | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    dispatch(fetchOrders());
  }, [dispatch, isAuthenticated, navigate]);

  if (loading) return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <OrderListSkeleton />
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-[var(--card)] p-10 rounded-lg border border-[var(--border)] shadow-xl text-center max-w-md">
            <div className="h-20 w-20 bg-[var(--destructive)]/10 rounded-full flex items-center justify-center mx-auto mb-6 text-[var(--destructive)]">
                <XCircle className="h-10 w-10" />
            </div>
            <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">Something went wrong</h2>
            <p className="text-[var(--muted-foreground)] mb-8 font-medium">{error}</p>
            <Button onClick={() => dispatch(fetchOrders())} className="w-full h-14 rounded-lg font-bold">Try again</Button>
        </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="font-display text-4xl font-semibold text-[var(--foreground)] tracking-tight mb-10">Orders</h1>

        {orders.length === 0 ? (
          <div className="bg-[var(--card)] rounded-lg border border-[var(--border)] p-10 sm:p-20 text-center">
            <div className="h-20 w-20 bg-[var(--secondary)] rounded-full flex items-center justify-center mx-auto mb-7 text-[var(--muted-foreground)]">
              <Package className="h-10 w-10" />
            </div>
            <h2 className="text-2xl font-bold text-[var(--foreground)] mb-3">No orders yet</h2>
            <p className="text-[var(--muted-foreground)] mb-8 max-w-md mx-auto leading-relaxed">Once you place an order, you'll be able to track it, manage it, and reorder from here.</p>
            <Link to="/products">
              <Button className="h-13 px-8 rounded-md font-semibold">
                Start shopping
                <ArrowRight className="ml-2.5 h-5 w-5" />
              </Button>
            </Link>
          </div>
        ) : (
          <div className="flex flex-col">
            {orders.map((order: any) => {
              const returnCase = activeReturnCase(order);
              return (
                <div key={order._id} className="flex flex-col sm:flex-row sm:items-center gap-5 py-6 border-b border-[var(--border)]">
                  <div className="flex -space-x-2 shrink-0">
                    {(order.items || []).slice(0, 3).map((item: any, idx: number) => (
                      <div key={idx} className="h-13 w-13 rounded-lg border-2 border-[var(--background)] bg-[var(--card)] p-1.5 flex items-center justify-center overflow-hidden">
                        <img src={getImageUrl(item.productImage)} alt="" className="max-h-full max-w-full object-contain" />
                      </div>
                    ))}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-xs text-[var(--muted-foreground)]">#{order.orderNumber || order._id.slice(-8).toUpperCase()}</div>
                    <OrderStatusMarker status={order.orderStatus} className="mt-1" />
                    <div className="text-xs text-[var(--muted-foreground)] mt-1">
                      Placed {new Date(order.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
                      {order.sellerOrders?.length > 1 && ` · ${order.sellerOrders.length} sellers`}
                    </div>
                  </div>

                  <div className="text-sm font-semibold text-[var(--foreground)] sm:w-24 sm:text-right">
                    ₹{(order.finalAmount || 0).toLocaleString()}
                  </div>

                  <div className="flex items-center gap-5 sm:w-52 sm:justify-end">
                    {returnCase ? (
                      <Link to={`/returns/${returnCase._id}`} className="text-sm font-semibold text-[var(--warning)]">
                        View return →
                      </Link>
                    ) : (order.orderStatus === 'pending' || order.orderStatus === 'processing') ? (
                      <button
                        onClick={() => setActiveModal({ type: 'cancel', orderId: order._id })}
                        className="text-sm font-semibold text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
                      >
                        Cancel
                      </button>
                    ) : null}
                    <Link to={`/orders/${order._id}`} className="text-sm font-semibold text-[var(--primary)]">
                      {order.orderStatus === 'delivered' ? 'View order →' : 'Track order →'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <OrderActionModal
            isOpen={!!activeModal}
            onClose={() => setActiveModal(null)}
            type={activeModal?.type || 'cancel'}
            orderId={activeModal?.orderId || ''}
            onConfirm={async (reason) => {
                if (activeModal?.type === 'cancel') {
                    dispatch(cancelOrder(activeModal.orderId));
                } else if (activeModal?.type === 'return') {
                    try {
                        await dispatch(returnOrder({ id: activeModal.orderId, reason: reason || '' })).unwrap();
                        toast.success('Return request submitted');
                    } catch (err: any) {
                        toast.error(err || 'Could not submit return request');
                    }
                }
            }}
        />
      </div>
    </div>
  );
};
