import React from 'react';
import { useParams, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { ArrowLeft, Check, ExternalLink, Loader2, Package, Truck } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { updateOrderStatus, createOrderShipment, retryAwb, fetchOrderById } from '../store/slices/ordersSlice';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { Modal } from '../components/Modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { ORDER_STATUS, StatusDot } from '../components/OrderStatus';
import { getImageUrl } from '../utils/imageHelper';

// Mirrors the backend's ALLOWED_TRANSITIONS (sellerOrderService) so the manual
// correction only offers moves that will actually be accepted.
const NEXT: Record<string, string[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto'],
  in_transit: ['out_for_delivery', 'delivered', 'failed_delivery', 'rto'],
  out_for_delivery: ['delivered', 'failed_delivery', 'rto'],
  failed_delivery: ['out_for_delivery', 'rto'],
};

const inr = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const PAYMENT_LABEL: Record<string, string> = { cod: 'Cash on delivery', online: 'Paid online', card: 'Card' };

/** Placed → Accepted → Shipped → Delivered. Cancelled/returned replace the tail. */
function Progress({ o }: { o: any }) {
  const status: string = o.status;
  const inFlight = ['shipped', 'in_transit', 'out_for_delivery', 'failed_delivery', 'rto'].includes(status);
  // index of the step the order is ON; 4 = past the last step (delivered/returned are finished, not 'current')
  const reached = status === 'cancelled' ? 0 : status === 'pending' ? 0 : status === 'processing' ? 1 : inFlight ? 2 : 4;
  const shippedLabel = status === 'in_transit' ? 'In transit' : status === 'out_for_delivery' ? 'Out for delivery' : status === 'failed_delivery' ? 'Delivery failed' : status === 'rto' ? 'Returning to you' : 'Shipped';
  const steps = [
    { label: 'Placed', date: o.createdAt },
    { label: 'Accepted' },
    { label: shippedLabel, date: o.shippedAt },
    { label: status === 'returned' ? 'Returned' : 'Delivered', date: o.deliveredAt },
  ];
  if (status === 'cancelled') {
    return (
      <ol className="flex items-center gap-3 text-sm">
        <li className="flex items-center gap-2"><Dot state="done" />Placed <span className="text-xs text-muted-foreground">{when(o.createdAt)}</span></li>
        <li className="h-px flex-1 bg-border" />
        <li className="flex items-center gap-2 text-muted-foreground"><Dot state="cancelled" />Cancelled <span className="text-xs">{when(o.cancelledAt)}</span></li>
      </ol>
    );
  }
  return (
    <ol className="grid grid-cols-4 gap-2">
      {steps.map((s, i) => {
        const state = i < reached ? 'done' : i === reached ? 'current' : 'todo';
        const bad = i === 2 && (status === 'failed_delivery' || status === 'rto');
        return (
          <li key={s.label} className="min-w-0">
            <div className="flex items-center gap-2">
              <Dot state={bad ? 'bad' : state} />
              {i < steps.length - 1 && <span className={`h-px flex-1 ${i < reached ? 'bg-[var(--success)]/60' : 'bg-border'}`} />}
            </div>
            <p className={`mt-2 text-sm truncate ${state === 'todo' ? 'text-muted-foreground' : 'font-medium'} ${bad ? 'text-[var(--destructive)]' : ''}`}>{s.label}</p>
            <p className="text-xs text-muted-foreground truncate min-h-4" title={s.date ? when(s.date) : undefined}>{state !== 'todo' && s.date ? day(s.date) : ''}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Dot({ state }: { state: 'done' | 'current' | 'todo' | 'bad' | 'cancelled' }) {
  if (state === 'done') return <span className="h-5 w-5 shrink-0 rounded-full bg-[var(--success)] text-white flex items-center justify-center"><Check className="h-3 w-3" /></span>;
  if (state === 'current') return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[var(--accent)] bg-[var(--accent)]/10" />;
  if (state === 'bad') return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[var(--destructive)] bg-[var(--destructive)]/10" />;
  if (state === 'cancelled') return <span className="h-5 w-5 shrink-0 rounded-full bg-muted-foreground/40" />;
  return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-border" />;
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4 text-sm">
    <span className="text-muted-foreground shrink-0">{label}</span>
    <span className="text-right min-w-0 break-words">{children}</span>
  </div>
);

export function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items: orders, loading: ordersLoading } = useSelector((state: RootState) => state.orders);
  const { profile: onboardingProfile, loaded: onboardingLoaded } = useSelector((state: RootState) => state.onboarding);
  const [busy, setBusy] = React.useState<'accept' | 'cancel' | 'ship' | 'awb' | null>(null);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [selectedLocation, setSelectedLocation] = React.useState('');

  const order: any = orders.find((o) => o._id === id);
  const locations = (onboardingProfile?.pickupLocations || []).filter((l: any) => l.isActive !== false);

  // A direct visit (refresh, bookmark) arrives with no orders loaded: fetch just this one
  React.useEffect(() => {
    if (id && !order) dispatch(fetchOrderById(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  React.useEffect(() => {
    if (!onboardingLoaded) dispatch(fetchOnboarding());
  }, [dispatch, onboardingLoaded]);

  React.useEffect(() => {
    if (order && !selectedLocation) {
      setSelectedLocation(order.pickupLocationId || locations.find((l: any) => l.isDefault)?.locationId || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?._id, locations.length]);

  const changeStatus = async (status: string, kind: 'accept' | 'cancel' | null) => {
    if (!order) return;
    setBusy(kind);
    try {
      await dispatch(updateOrderStatus({ id: order._id, status })).unwrap();
      toast.success(status === 'processing' ? 'Order accepted' : status === 'cancelled' ? 'Order cancelled' : `Marked as ${ORDER_STATUS[status]?.label.toLowerCase() || status}`);
    } catch (error: any) {
      // The backend names the reason for an illegal move — show it
      toast.error(typeof error === 'string' ? error : 'Failed to update status');
    } finally {
      setBusy(null);
      setConfirmCancel(false);
    }
  };

  const createShipment = async () => {
    if (!order) return;
    setBusy('ship');
    try {
      const result = await dispatch(createOrderShipment({ id: order._id, pickupLocationId: selectedLocation || undefined })).unwrap();
      if (result.awbError) toast.warning(`Shipment created, but no courier could be assigned yet: ${result.awbError}`);
      else toast.success('Shipment created');
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to create shipment — check Shiprocket is configured');
    } finally {
      setBusy(null);
    }
  };

  const retryCourier = async () => {
    if (!order) return;
    setBusy('awb');
    try {
      await dispatch(retryAwb(order._id)).unwrap();
      toast.success('Courier assigned');
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'No courier is available to assign right now');
    } finally {
      setBusy(null);
    }
  };

  if (!order) {
    if (ordersLoading) {
      return (
        <div className="max-w-5xl space-y-6">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <div className="grid lg:grid-cols-3 gap-6">
            <Skeleton className="lg:col-span-2 h-64 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </div>
      );
    }
    return (
      <div className="text-center py-16">
        <p className="font-medium">Order not found</p>
        <p className="text-sm text-muted-foreground mt-1">It may belong to another seller or no longer exist.</p>
        <Button onClick={() => navigate('/orders')} className="mt-4">Back to orders</Button>
      </div>
    );
  }

  const status: string = order.status;
  const parent = order.order || {};
  const addr = parent.shippingAddress || {};
  const customer = parent.userId || {};
  const units = (order.items || []).reduce((n: number, it: any) => n + (it.quantity || 0), 0);
  const manualOptions = NEXT[status] || [];
  const deadline = ['pending', 'processing'].includes(status) && order.dispatchDeadline ? order.dispatchDeadline : null;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <button type="button" onClick={() => navigate('/orders')} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="h-4 w-4" />
          Orders
        </button>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-2xl font-semibold font-mono tracking-tight">{parent.orderNumber}</h1>
          <StatusDot status={status} className="text-sm font-medium" />
          {order.isDispatchOverdue && <span className="text-sm font-medium text-[var(--destructive)]">Ship overdue</span>}
        </div>
        <p className="text-sm text-muted-foreground mt-1">Placed {when(order.createdAt)}</p>
      </div>

      {/* What to do next — changes with the order's state */}
      <section className="rounded-xl border bg-card p-5 space-y-5">
        <Progress o={order} />
        <div className="border-t pt-5">
          {status === 'pending' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-medium">Accept this order</p>
                <p className={`text-sm ${order.isDispatchOverdue ? 'text-[var(--destructive)]' : 'text-muted-foreground'}`}>
                  {deadline ? `Ship by ${when(deadline)}` : 'Accepting tells the customer you are preparing it.'}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setConfirmCancel(true)} disabled={busy !== null}>Cancel order</Button>
                <Button onClick={() => changeStatus('processing', 'accept')} disabled={busy !== null}>
                  {busy === 'accept' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Accept order
                </Button>
              </div>
            </div>
          )}

          {status === 'processing' && !order.shipmentId && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-medium">Create the shipment</p>
                  <p className={`text-sm ${order.isDispatchOverdue ? 'text-[var(--destructive)]' : 'text-muted-foreground'}`}>
                    {deadline ? `Ship by ${when(deadline)} · ` : ''}Books a courier and gives you an AWB.
                  </p>
                </div>
                <Button variant="outline" onClick={() => setConfirmCancel(true)} disabled={busy !== null}>Cancel order</Button>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {locations.length > 0 && (
                  <div className="space-y-1 min-w-[220px]">
                    <label className="text-xs font-medium text-muted-foreground">Ship from</label>
                    <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                      <SelectTrigger><SelectValue placeholder="Select a pickup location" /></SelectTrigger>
                      <SelectContent>
                        {locations.map((l: any) => (
                          <SelectItem key={l.locationId} value={l.locationId}>{l.name}{l.isDefault ? ' (default)' : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <Button onClick={createShipment} disabled={busy !== null}>
                  {busy === 'ship' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Truck className="h-4 w-4 mr-2" />}
                  Create shipment
                </Button>
              </div>
            </div>
          )}

          {order.shipmentId && !['delivered', 'cancelled', 'returned'].includes(status) && (
            <div className="space-y-3">
              {order.awb ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">{order.courierName || 'Courier'} · <span className="font-mono text-sm">{order.awb}</span></p>
                    <p className="text-sm text-muted-foreground">
                      {status === 'failed_delivery' ? 'The delivery attempt failed — the courier will retry or return it.' : status === 'rto' ? 'This order is being sent back to you.' : 'Tracking updates itself from the courier.'}
                    </p>
                  </div>
                  {order.trackingUrl && (
                    <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-[var(--info)] hover:underline">
                      Track shipment <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Waiting for a courier</p>
                    <p className="text-sm text-[var(--warning)]">{order.awbError ? `No courier could be assigned: ${order.awbError}` : 'The shipment is created, but no courier has been assigned yet.'}</p>
                  </div>
                  <Button variant="outline" onClick={retryCourier} disabled={busy !== null}>
                    {busy === 'awb' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Retry courier assignment
                  </Button>
                </div>
              )}
            </div>
          )}

          {status === 'delivered' && (
            <p className="text-sm text-muted-foreground">Delivered{order.deliveredAt ? ` on ${when(order.deliveredAt)}` : ''}. Your payout of <span className="font-medium text-foreground">{inr(order.payableAmount)}</span> is added to your settlement after the holdback period.</p>
          )}
          {status === 'cancelled' && <p className="text-sm text-muted-foreground">This order was cancelled and its items were returned to stock.</p>}
          {status === 'returned' && <p className="text-sm text-muted-foreground">This order was returned and refunded.</p>}
          {['shipped', 'in_transit', 'out_for_delivery'].includes(status) && !order.shipmentId && (
            <p className="text-sm text-muted-foreground">No shipment is recorded for this order. Its status was set manually.</p>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-xl border bg-card">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <h2 className="font-semibold">Items</h2>
              <span className="text-sm text-muted-foreground">{units} unit{units === 1 ? '' : 's'}</span>
            </div>
            <ul className="divide-y">
              {order.items?.map((item: any, i: number) => (
                <li key={i} className="flex items-center gap-4 px-5 py-4">
                  <div className="h-12 w-12 shrink-0 rounded-md border bg-secondary overflow-hidden flex items-center justify-center text-muted-foreground">
                    {item.productImage ? <img src={getImageUrl(item.productImage)} alt="" className="h-full w-full object-cover" /> : <Package className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{item.productTitle}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.variantLabel ? `${item.variantLabel} · ` : ''}
                      {item.quantity} × {inr(item.price)}
                      {item.sku && <span className="ml-2 font-mono text-xs">{item.sku}</span>}
                    </p>
                  </div>
                  <p className="font-medium tabular-nums">{inr(item.price * item.quantity)}</p>
                </li>
              ))}
            </ul>
            <div className="border-t px-5 py-4 space-y-2 text-sm">
              <Row label="Subtotal">{inr(order.subtotal)}</Row>
              {order.payableAmount < order.subtotal && (
                <Row label="Platform deduction (placed before commission was removed)"><span className="text-[var(--destructive)]">−{inr(order.subtotal - order.payableAmount)}</span></Row>
              )}
              <div className="flex justify-between pt-2 border-t font-semibold text-base">
                <span>You receive</span>
                <span className="tabular-nums">{inr(order.payableAmount)}</span>
              </div>
            </div>
          </section>

          {manualOptions.length > 0 && (
            <details className="rounded-xl border bg-card group">
              <summary className="cursor-pointer select-none px-5 py-4 text-sm font-medium flex items-center justify-between">
                Correct the status manually
                <span className="text-xs font-normal text-muted-foreground group-open:hidden">For fixing a mistake</span>
              </summary>
              <div className="px-5 pb-5 space-y-2">
                <p className="text-xs text-muted-foreground">
                  In transit, out for delivery and delivered normally update themselves from courier tracking — only change them by hand to correct something.
                </p>
                <Select value="" onValueChange={(v) => changeStatus(v, v === 'cancelled' ? 'cancel' : null)}>
                  <SelectTrigger className="max-w-xs"><SelectValue placeholder="Move this order to…" /></SelectTrigger>
                  <SelectContent>
                    {manualOptions.map((v) => (
                      <SelectItem key={v} value={v}>{ORDER_STATUS[v]?.label || v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </details>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border bg-card p-5 space-y-3">
            <h2 className="font-semibold">Customer</h2>
            <div className="text-sm space-y-0.5">
              <p className="font-medium">{addr.name || customer.name || 'Guest'}</p>
              {customer.email && <p className="text-muted-foreground break-all">{customer.email}</p>}
              {addr.phone && <p className="text-muted-foreground">{addr.phone}</p>}
            </div>
            <div className="border-t pt-3 text-sm text-muted-foreground leading-relaxed">
              <p className="text-xs font-medium text-foreground mb-1">Ship to</p>
              <p>{addr.street}</p>
              <p>{[addr.city, addr.state].filter(Boolean).join(', ')} {addr.zipCode}</p>
              {addr.country && <p>{addr.country}</p>}
            </div>
          </section>

          <section className="rounded-xl border bg-card p-5 space-y-3">
            <h2 className="font-semibold">Payment</h2>
            <Row label="Method">{PAYMENT_LABEL[parent.paymentMethod] || parent.paymentMethod || '—'}</Row>
            <Row label="Status"><span className="capitalize">{String(parent.paymentStatus || '—').replace(/_/g, ' ')}</span></Row>
            {parent.paymentMethod === 'cod' && parent.paymentStatus !== 'paid' && !['delivered', 'cancelled', 'returned'].includes(status) && (
              <p className="text-xs text-muted-foreground">The courier collects payment from the customer on delivery.</p>
            )}
          </section>

          {(order.pickupLocationName || order.shipmentId || order.awb) && (
            <section className="rounded-xl border bg-card p-5 space-y-3">
              <h2 className="font-semibold">Shipment</h2>
              {order.fulfilmentSplit && (
                <p className="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/5 p-3 text-xs text-[var(--warning)]">
                  No single warehouse had everything, so this order's items come from more than one warehouse. Collect them before packing.
                </p>
              )}
              {order.courierName && <Row label="Courier">{order.courierName}</Row>}
              {order.awb && <Row label="AWB"><span className="font-mono text-xs">{order.awb}</span></Row>}
              {order.shippedAt && <Row label="Shipped">{when(order.shippedAt)}</Row>}
              {order.deliveredAt && <Row label="Delivered">{when(order.deliveredAt)}</Row>}
              {order.pickupLocationName && <Row label="Ships from">{order.pickupLocationName}</Row>}
              {order.shipmentId && <Row label="Shipment ID"><span className="font-mono text-xs">{order.shipmentId}</span></Row>}
              {order.trackingUrl && (
                <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--info)] hover:underline">
                  Track shipment <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </section>
          )}
        </aside>
      </div>

      <Modal
        isOpen={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this order?"
        footer={
          <div className="flex gap-2 w-full sm:justify-end">
            <Button variant="outline" onClick={() => setConfirmCancel(false)} disabled={busy === 'cancel'}>Keep order</Button>
            <Button variant="destructive" onClick={() => changeStatus('cancelled', 'cancel')} disabled={busy === 'cancel'}>
              {busy === 'cancel' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Cancel order
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted-foreground">
          The customer is notified, the items go back into your stock, and this can't be undone.
        </p>
      </Modal>
    </div>
  );
}
