import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOrderById, cancelOrder, returnOrder } from '../store/ordersSlice';
import { addToCart } from '../store/cartSlice';
import { ArrowLeft, MapPin, Truck, ArrowRight, XCircle, RotateCcw, Ban, MessageSquare, Printer, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { OrderTimelineSkeleton } from '../components/Skeletons';
import { OrderActionModal } from '../components/OrderActionModal';
import { OrderStatusMarker } from '../components/OrderStatusMarker';
import { RouteTimeline } from '../components/RouteTimeline';
import { getImageUrl } from '../utils/imageHelper';
import { submitComplaint } from '../store/complaintsSlice';
import { activeReturnCase, RETURN_STATUS_LABEL } from '../utils/returnStatus';
import { activeComplaints, COMPLAINT_STATUS_LABEL } from '../utils/complaintStatus';
import { toast } from 'sonner';

const COMPLAINT_CATEGORIES = [
  { value: 'product_quality', label: 'Product Quality' },
  { value: 'delivery_delay', label: 'Delivery Delay' },
  { value: 'wrong_item', label: 'Wrong Item' },
  { value: 'seller_unresponsive', label: 'Seller Unresponsive' },
  { value: 'other', label: 'Other' },
];

// Order-level exceptional states — only shown once EVERY sub-order has
// converged on the same terminal status (see orderService.computeOverallStatus).
// A single seller's own terminal state is shown inline on their own
// RouteTimeline block instead — this banner is for the whole-order case.
const ORDER_EXCEPTION: Record<string, { label: string; description: string }> = {
  rto: { label: 'Returned to origin', description: 'The courier was unable to deliver this and it is on its way back to the seller.' },
  failed_delivery: { label: 'Delivery attempt failed', description: 'A delivery attempt was unsuccessful — the courier will retry or this will be returned to the seller.' },
  returned: { label: 'Returned & refunded', description: 'This order was returned and your refund has been processed.' },
};

/** Order Detail — the command center for one purchase. Renders one RouteTimeline per seller sub-order (a multi-brand cart splits into several), since there's no single "order status" field on the backend, only an aggregate computed from each seller's own progress. */
export const OrderTrackingPage = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { currentOrder: order, loading, error } = useSelector((state: RootState) => state.orders);

  const [activeModal, setActiveModal] = useState<{ type: 'cancel' | 'return', orderId: string } | null>(null);
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaintSellerOrderId, setComplaintSellerOrderId] = useState('');
  const [complaintCategory, setComplaintCategory] = useState('product_quality');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [buyingAgain, setBuyingAgain] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (orderId) {
      dispatch(fetchOrderById(orderId));
    }
  }, [dispatch, isAuthenticated, navigate, orderId]);

  const exception = order ? ORDER_EXCEPTION[order.orderStatus] : undefined;
  const returnCase = order ? activeReturnCase(order) : null;
  const returnBanner = returnCase && order?.orderStatus !== 'returned' ? RETURN_STATUS_LABEL[returnCase.status] : undefined;
  const complaints = order ? activeComplaints(order) : [];

  const handleBuyAgain = async () => {
    if (!order?.items?.length) return;
    setBuyingAgain(true);
    let added = 0;
    for (const item of order.items) {
      try {
        await dispatch(addToCart({ productId: item.productId, quantity: item.quantity, variantId: item.variantId })).unwrap();
        added += 1;
      } catch {
        // Item may no longer be active/in stock — skip it rather than block the rest, and say so below.
      }
    }
    setBuyingAgain(false);
    if (added === order.items.length) {
      toast.success('All items added to your cart');
    } else if (added > 0) {
      toast.success(`${added} of ${order.items.length} items added — some are no longer available`);
    } else {
      toast.error('These items are no longer available to reorder');
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <OrderTimelineSkeleton />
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
            <Button onClick={() => navigate('/orders')} className="w-full h-14 rounded-lg font-bold">Back to Orders</Button>
        </div>
    </div>
  );

  if (!order) return null;

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        <Link to="/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-8">
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[var(--border)] pb-7 mb-8">
          <div className="space-y-2.5">
            <div className="font-mono text-sm text-[var(--muted-foreground)]">
              #{order.orderNumber || orderId?.slice(-8).toUpperCase()}
            </div>
            <div className="flex items-center gap-3">
              <OrderStatusMarker status={order.orderStatus} className="[&_span:last-child]:text-3xl [&_span:last-child]:font-display [&_span:last-child]:font-semibold" />
            </div>
            <div className="text-sm text-[var(--muted-foreground)]">
              Placed {new Date(order.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              {order.sellerOrders?.length > 1 && ` · ${order.sellerOrders.length} sellers`}
            </div>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => window.print()} className="h-11 rounded-md font-semibold">
              <Printer className="h-4 w-4 mr-2" />
              Save receipt
            </Button>
            <Button
              variant="outline"
              onClick={handleBuyAgain}
              disabled={buyingAgain}
              className="h-11 rounded-md font-semibold"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${buyingAgain ? 'animate-spin' : ''}`} />
              Buy again
            </Button>
          </div>
        </div>

        {exception && (
          <div className="mb-8 bg-[var(--destructive)]/5 border border-[var(--destructive)]/20 rounded-lg p-6 flex items-center gap-5">
            <div className="h-12 w-12 bg-[var(--card)] rounded-lg flex items-center justify-center shadow-sm text-[var(--destructive)] shrink-0">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-[var(--foreground)]">{exception.label}</p>
              <p className="text-sm text-[var(--muted-foreground)]">{exception.description}</p>
            </div>
          </div>
        )}

        {returnBanner && returnCase && (
          <div className="mb-8 bg-[var(--warning)]/5 border border-[var(--warning)]/20 rounded-lg p-6 flex items-center gap-5">
            <div className="h-12 w-12 bg-[var(--card)] rounded-lg flex items-center justify-center shadow-sm text-[var(--warning)] shrink-0">
              <RotateCcw className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-[var(--foreground)]">{returnBanner.label}</p>
              <p className="text-sm text-[var(--muted-foreground)]">{returnBanner.description}</p>
            </div>
            <Link to={`/returns/${returnCase._id}`} className="text-sm font-bold text-[var(--primary)] whitespace-nowrap">
              View return →
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-10 items-start">

          {/* LEFT — one route timeline per seller sub-order */}
          <div className="flex flex-col gap-11">
            {order.sellerOrders?.map((so: any, i: number) => (
              <div key={so._id} className={i > 0 ? 'pt-11 border-t border-[var(--border)]' : ''}>
                <div className="flex items-center justify-between mb-6">
                  <div className="font-bold text-[var(--foreground)]">{so.seller?.businessName || so.seller?.name || 'Seller'}</div>
                  <OrderStatusMarker status={so.status} dotOnly={false} />
                </div>

                <div className="flex gap-9">
                  <div className="w-56 shrink-0">
                    <RouteTimeline sellerOrder={so} />
                  </div>
                  <div className="flex-1 flex flex-col gap-4">
                    {so.items?.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-4">
                        <div className="h-14 w-14 rounded-lg border border-[var(--border)] bg-[var(--card)] p-2 flex items-center justify-center shrink-0">
                          <img src={getImageUrl(item.productImage)} alt="" className="max-h-full max-w-full object-contain" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[var(--foreground)] truncate">{item.productTitle}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">{item.variantLabel ? `${item.variantLabel} · ` : ''}Qty {item.quantity}</p>
                        </div>
                        <p className="text-sm font-semibold text-[var(--foreground)]">₹{item.total?.toLocaleString()}</p>
                      </div>
                    ))}
                    {(so.awb || so.courierName || so.shippedAt) && (
                      <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50 p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-3">Shipment</p>
                        <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1.5 text-sm">
                          {so.courierName && (<><dt className="text-[var(--muted-foreground)]">Courier</dt><dd className="font-medium">{so.courierName}</dd></>)}
                          {so.awb && (<><dt className="text-[var(--muted-foreground)]">Tracking no.</dt><dd className="font-mono font-medium">{so.awb}</dd></>)}
                          {so.shippedAt && (<><dt className="text-[var(--muted-foreground)]">Shipped</dt><dd className="font-medium">{new Date(so.shippedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></>)}
                          {so.deliveredAt && (<><dt className="text-[var(--muted-foreground)]">Delivered</dt><dd className="font-medium">{new Date(so.deliveredAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></>)}
                        </dl>
                        {so.trackingUrl && (
                          <a href={so.trackingUrl} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-[var(--primary)] mt-3">
                            Track shipment →
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* RIGHT — delivery, payment, help */}
          <div className="flex flex-col gap-9">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-3">Delivery</div>
              <div className="text-sm leading-relaxed text-[var(--foreground)]">
                {order.shippingAddress?.name}<br />
                {order.shippingAddress?.street}<br />
                {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.zipCode}<br />
                {order.shippingAddress?.country}
              </div>
              {order.sellerOrders?.some((so: any) => so.courierName) && (
                <div className="mt-4 pt-4 border-t border-[var(--border)] flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-[var(--muted-foreground)]" />
                  <span className="text-[var(--muted-foreground)]">
                    {order.sellerOrders.find((so: any) => so.courierName)?.courierName}
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-3">Payment</div>
              <div className="flex justify-between text-sm py-1.5">
                <span className="text-[var(--muted-foreground)]">Subtotal</span>
                <span className="font-medium text-[var(--foreground)]">₹{order.totalAmount?.toLocaleString()}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-sm py-1.5">
                  <span className="text-[var(--muted-foreground)]">Discount</span>
                  <span className="font-medium text-[var(--success)]">-₹{order.discountAmount?.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-sm py-1.5">
                <span className="text-[var(--muted-foreground)]">Shipping</span>
                <span className="font-medium text-[var(--foreground)]">{order.shippingCost ? `₹${order.shippingCost.toLocaleString()}` : 'Free'}</span>
              </div>
              <div className="flex justify-between pt-3 mt-1 border-t border-[var(--border)]">
                <span className="font-bold text-[var(--foreground)]">Total</span>
                <span className="font-bold text-[var(--foreground)]">₹{order.finalAmount?.toLocaleString()}</span>
              </div>
              <div className="mt-3 text-xs text-[var(--muted-foreground)]">
                {order.paymentMethod === 'cod'
                  ? `Cash on Delivery — you'll pay ₹${order.finalAmount?.toLocaleString()} when your order arrives.`
                  : `Paid via ${order.paymentMethod} · ${(order.paymentStatus || 'pending').replace(/_/g, ' ')}`}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-3">Need help?</div>
              <div className="flex flex-col gap-2.5">
                {(order.orderStatus === 'pending' || order.orderStatus === 'processing') && (
                  <button
                    onClick={() => setActiveModal({ type: 'cancel', orderId: order._id })}
                    className="flex items-center justify-between text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-md px-4 py-3 hover:bg-[var(--secondary)] transition-colors"
                  >
                    <span className="flex items-center gap-2"><Ban className="h-4 w-4" /> Cancel order</span>
                    <ArrowRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                  </button>
                )}
                {returnCase ? (
                  <Link to={`/returns/${returnCase._id}`} className="flex items-center justify-between text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-md px-4 py-3 hover:bg-[var(--secondary)] transition-colors">
                    <span className="flex items-center gap-2"><RotateCcw className="h-4 w-4" /> {RETURN_STATUS_LABEL[returnCase.status]?.label || 'Return in progress'}</span>
                    <ArrowRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                  </Link>
                ) : order.orderStatus === 'delivered' ? (
                  <button
                    onClick={() => setActiveModal({ type: 'return', orderId: order._id })}
                    className="flex items-center justify-between text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-md px-4 py-3 hover:bg-[var(--secondary)] transition-colors"
                  >
                    <span className="flex items-center gap-2"><RotateCcw className="h-4 w-4" /> Request return</span>
                    <ArrowRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                  </button>
                ) : null}
                {complaints.map((c) => (
                  <Link key={c._id} to={`/complaints/${c._id}`} className="flex items-center justify-between text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-md px-4 py-3 hover:bg-[var(--secondary)] transition-colors">
                    <span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /> {COMPLAINT_STATUS_LABEL[c.status]?.label || 'Complaint in progress'}</span>
                    {c.isOverdue && <span className="text-[10px] font-bold uppercase text-[var(--destructive)]">Overdue</span>}
                  </Link>
                ))}
                <button
                  onClick={() => {
                    setComplaintSellerOrderId(order.sellerOrders?.[0]?._id || '');
                    setComplaintOpen(true);
                  }}
                  className="flex items-center justify-between text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-md px-4 py-3 hover:bg-[var(--secondary)] transition-colors"
                >
                  <span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /> Contact support</span>
                  <ArrowRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                </button>
              </div>
            </div>
          </div>
        </div>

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

        <Dialog open={complaintOpen} onOpenChange={setComplaintOpen}>
            <DialogContent className="sm:max-w-[425px] rounded-xl border-[var(--border)] shadow-2xl">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-bold text-[var(--foreground)] tracking-tight">Contact support</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-2">
                    {order.sellerOrders?.length > 1 && (
                        <Select value={complaintSellerOrderId} onValueChange={setComplaintSellerOrderId}>
                            <SelectTrigger className="rounded-xl">
                                <SelectValue placeholder="Which item?" />
                            </SelectTrigger>
                            <SelectContent>
                                {order.sellerOrders.map((so: any) => (
                                    <SelectItem key={so._id} value={so._id}>
                                        {so.items?.[0]?.productTitle}{so.items?.length > 1 ? ` +${so.items.length - 1} more` : ''}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <Select value={complaintCategory} onValueChange={setComplaintCategory}>
                        <SelectTrigger className="rounded-xl">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {COMPLAINT_CATEGORIES.map((c) => (
                                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Textarea
                        placeholder="Describe what went wrong..."
                        value={complaintDescription}
                        onChange={(e) => setComplaintDescription(e.target.value)}
                        className="min-h-[100px] rounded-xl border-[var(--border)]"
                    />
                    {complaintDescription.trim().length < 10 && (
                        <p className="text-xs text-[var(--muted-foreground)]">Please add a little more detail so the seller can help — at least 10 characters.</p>
                    )}
                </div>
                <DialogFooter className="flex gap-3 sm:gap-0">
                    <Button variant="ghost" onClick={() => setComplaintOpen(false)} className="rounded-xl font-bold h-12 px-6">
                        Cancel
                    </Button>
                    <Button
                        disabled={submittingComplaint || !complaintSellerOrderId || complaintDescription.trim().length < 10}
                        onClick={async () => {
                            setSubmittingComplaint(true);
                            try {
                                await dispatch(submitComplaint({
                                    sellerOrderId: complaintSellerOrderId,
                                    category: complaintCategory,
                                    description: complaintDescription,
                                })).unwrap();
                                toast.success('Message sent — the seller will respond soon');
                                setComplaintOpen(false);
                                setComplaintDescription('');
                                if (orderId) dispatch(fetchOrderById(orderId));
                            } catch (err: any) {
                                toast.error(err || 'Failed to send message');
                            } finally {
                                setSubmittingComplaint(false);
                            }
                        }}
                        className="h-12 px-8 rounded-xl font-bold"
                    >
                        Send
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};
