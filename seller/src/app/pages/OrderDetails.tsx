import React from 'react';
import { useParams, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { updateOrderStatus, createOrderShipment, retryAwb, fetchOrderById } from '../store/slices/ordersSlice';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/StatusBadge';
import { ArrowLeft, Package, User, MapPin, CreditCard, Truck, Loader2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed_delivery', label: 'Delivery Attempt Failed' },
  { value: 'rto', label: 'Returned to Origin (RTO)' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items: orders, loading: ordersLoading } = useSelector((state: RootState) => state.orders);
  const { profile: onboardingProfile, loaded: onboardingLoaded } = useSelector((state: RootState) => state.onboarding);
  const [creatingShipment, setCreatingShipment] = React.useState(false);
  const [retryingAwb, setRetryingAwb] = React.useState(false);
  const [selectedLocation, setSelectedLocation] = React.useState<string>('');

  const order = orders.find((o) => o._id === id);
  const locations = (onboardingProfile?.pickupLocations || []).filter((l: any) => l.isActive !== false);

  // A direct visit to this URL (refresh, bookmark, deep link) used to arrive
  // with an empty orders list and re-fetch the ENTIRE order list just to
  // find this one order — fetches just this order instead.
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

  const handleStatusUpdate = async (newStatus: string) => {
    if (order) {
      try {
        await dispatch(
          updateOrderStatus({ id: order._id, status: newStatus })
        ).unwrap();
        toast.success(`Status updated to ${newStatus}`);
      } catch (error: any) {
        // The backend rejects an illegal transition (e.g. pending ->
        // delivered) with a specific reason — show it instead of a generic
        // message, so the seller actually learns why their click didn't work.
        toast.error(typeof error === 'string' ? error : 'Failed to update status');
      }
    }
  };

  const handleCreateShipment = async () => {
    if (!order) return;
    setCreatingShipment(true);
    try {
      const result = await dispatch(createOrderShipment({ id: order._id, pickupLocationId: selectedLocation || undefined })).unwrap();
      if (result.awbError) {
        // Shipment itself succeeded — only courier assignment failed. Not an
        // error toast (nothing about the seller's action failed), but the
        // real reason instead of pretending everything went perfectly.
        toast.warning(`Shipment created, but no courier could be assigned yet: ${result.awbError}`);
      } else {
        toast.success('Shipment created');
      }
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to create shipment — check Shiprocket is configured');
    } finally {
      setCreatingShipment(false);
    }
  };

  const handleRetryAwb = async () => {
    if (!order) return;
    setRetryingAwb(true);
    try {
      await dispatch(retryAwb(order._id)).unwrap();
      toast.success('Courier assigned');
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'No courier is available to assign right now');
    } finally {
      setRetryingAwb(false);
    }
  };

  if (!order) {
    if (ordersLoading) {
      return (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" />
        </div>
      );
    }
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Order not found</p>
        <Button onClick={() => navigate('/orders')} className="mt-4">
          Back to Orders
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/orders')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-semibold">Order Details</h1>
          <p className="text-muted-foreground">{order.order?.orderNumber}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Customer Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{(order.order?.userId as any)?.name || 'Guest'}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{(order.order?.userId as any)?.email || 'N/A'}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Shipping Address
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            <p className="font-bold">{order.order?.shippingAddress?.name}</p>
            <p>{order.order?.shippingAddress?.street}</p>
            <p>{order.order?.shippingAddress?.city}, {order.order?.shippingAddress?.state} {order.order?.shippingAddress?.zipCode}</p>
            <p className="text-muted-foreground">{order.order?.shippingAddress?.phone}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Order Items
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {order.items?.map((item, index) => (
              <div key={index} className="flex justify-between items-center py-3 border-b last:border-0">
                <div className="flex gap-4 items-center">
                  <div className="h-12 w-12 bg-secondary/50 rounded p-1">
                     <img src={item.productImage} alt="" className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <p className="font-medium">{item.productTitle}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.variantLabel ? `${item.variantLabel} · ` : ''}Quantity: {item.quantity}
                      {item.sku ? <span className="ml-2 font-mono text-xs">{item.sku}</span> : null}
                    </p>
                  </div>
                </div>
                <p className="font-medium">₹{(item.price * item.quantity).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Payout Breakdown</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-medium">₹{order.subtotal?.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-[var(--destructive)]">
            <span>Platform commission ({order.commissionPercent}%)</span>
            <span>-₹{order.commissionAmount?.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t font-semibold text-lg">
            <span>You Receive</span>
            <span>₹{order.payableAmount?.toLocaleString()}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Order Status Management</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Phase:</span>
            <StatusBadge status={order.status} />
            {(order as any).isDispatchOverdue && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--destructive)]/10 px-2.5 py-0.5 text-[11px] font-bold text-[var(--destructive)]">
                Ship overdue
              </span>
            )}
          </div>

          {(order as any).dispatchDeadline && ['pending', 'processing'].includes(order.status) && (
            <p className={`text-sm ${(order as any).isDispatchOverdue ? 'text-[var(--destructive)] font-medium' : 'text-muted-foreground'}`}>
              Dispatch by: {new Date((order as any).dispatchDeadline).toLocaleString()}
            </p>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium">Transition Status</label>
            <Select onValueChange={handleStatusUpdate} value={order.status}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              In transit / out for delivery / delivered normally update themselves from courier tracking —
              only change these by hand to correct something.
            </p>
          </div>

          <div className="text-xs text-muted-foreground space-y-1">
            <p>Order Date: {new Date(order.createdAt).toLocaleString()}</p>
            <p>Last Updated: {new Date(order.updatedAt).toLocaleString()}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Shipment
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {order.shipmentId ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Shipment ID</span><span className="font-mono">{order.shipmentId}</span></div>
              {order.awb ? (
                <>
                  <div className="flex justify-between"><span className="text-muted-foreground">AWB</span><span className="font-mono">{order.awb}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Courier</span><span>{order.courierName || 'N/A'}</span></div>
                  {order.trackingUrl && (
                    <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--info)] hover:underline text-xs">
                      Track on courier site <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-[var(--warning)] text-xs">
                    {order.awbError
                      ? `No courier could be assigned: ${order.awbError}`
                      : 'Shipment created, but no courier has been assigned yet.'}
                  </p>
                  <Button size="sm" variant="outline" onClick={handleRetryAwb} disabled={retryingAwb}>
                    {retryingAwb && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
                    Retry courier assignment
                  </Button>
                </div>
              )}
              {order.pickupLocationName && (
                <div className="flex justify-between"><span className="text-muted-foreground">Ships from</span><span>{order.pickupLocationName}</span></div>
              )}
            </div>
          ) : order.status === 'processing' ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Create the shipment to book a courier and get an AWB.</p>
              {locations.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Ship from</label>
                  <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a pickup location" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((l: any) => (
                        <SelectItem key={l.locationId} value={l.locationId}>
                          {l.name}{l.isDefault ? ' (Default)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button onClick={handleCreateShipment} disabled={creatingShipment}>
                {creatingShipment && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Create Shipment
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Move this order to "Processing" to create a shipment.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
