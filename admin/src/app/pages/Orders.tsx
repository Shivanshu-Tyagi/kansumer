import { SortHead, SortState } from '../components/SortHeader';
import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchOrders, cancelOrder, Order } from '../store/slices/orderSlice';
import { Search, X, ShoppingBag, Loader2, AlertTriangle, ChevronLeft, ChevronRight, Ban } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { ExportButton } from '../components/ExportButton';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { useDebounced } from '../hooks/useProductPage';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../components/ui/sheet';
import { toast } from 'sonner';
import { StatTiles } from '../components/StatTiles';
import { useScreenStats } from '../hooks/useScreenStats';
import { ShoppingBag as StatShoppingBag, Clock as StatClock, Truck as StatTruck, CheckCircle2 as StatCheckCircle2, TriangleAlert as StatTriangleAlert } from 'lucide-react';

const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto', 'cancelled'];
const PAGE_SIZE = 20;

export function Orders() {
  const dispatch = useDispatch<AppDispatch>();
  const { orders, pagination, loading, error } = useSelector((state: RootState) => state.order);
  const [activeTab, setActiveTab] = useState('all');
  const stats = useScreenStats<{ total: number; toDispatch: number; inTransit: number; delivered: number; needsAttention: number }>('admin', 'orders', orders);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  // Page is remembered with the filters it belongs to: changing a filter reads as page 1
  // immediately (no extra fetch with new filter + old page)
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  // Sorted by the server, which orders the whole list (the screen only ever holds one page)
  const [sort, setSort] = useState<SortState | null>(null);
  const FIRST_DIR: Record<string, 'asc' | 'desc'> = { createdAt: 'desc', finalAmount: 'desc' };
  const toggleSort = (key: string) =>
    setSort((cur) => {
      const first = FIRST_DIR[key] || 'asc';
      if (!cur || cur.key !== key) return { key, dir: first };
      if (cur.dir === first) return { key, dir: first === 'asc' ? 'desc' : 'asc' };
      return null;
    });
  const filterKey = `${activeTab}|${debouncedSearch}|${sort?.key}|${sort?.dir}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (fn: (p: number) => number) => setPageState({ key: filterKey, page: fn(page) });
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Status tabs now drive the real server-side filter (see orderService.
  // getAllOrders' `status` param) instead of only filtering whatever ~20
  // most-recent orders happened to already be fetched — switching tabs
  // resets to page 1 of that status's own real result set.
  useEffect(() => {
    dispatch(fetchOrders({ page, limit: PAGE_SIZE, status: activeTab === 'all' ? undefined : activeTab, search: debouncedSearch || undefined, sortBy: sort?.key, sortOrder: sort?.dir }));
  }, [dispatch, activeTab, page, debouncedSearch, sort]);

  const handleTabChange = (value: string) => setActiveTab(value);

  // Admin previously had no way to cancel or intervene on a whole Order at
  // all — only ever a viewer. Same real scope as the customer's own cancel
  // action: only works while at least one seller sub-order hasn't shipped
  // yet (see orderService.adminCancelOrder).
  const handleCancelOrder = async () => {
    if (!selectedOrder) return;
    if (!window.confirm(`Cancel order #${selectedOrder.orderNumber}? This can't be undone.`)) return;
    setCancelling(true);
    try {
      const updated = await dispatch(cancelOrder(selectedOrder._id)).unwrap();
      setSelectedOrder(updated);
      toast.success('Order cancelled');
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'delivered': return <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border-green-200">Delivered</Badge>;
      case 'out_for_delivery': return <Badge className="bg-cyan-100 text-cyan-700 hover:bg-cyan-100 border-cyan-200">Out for Delivery</Badge>;
      case 'in_transit': return <Badge className="bg-indigo-100 text-indigo-700 hover:bg-indigo-100 border-indigo-200">In Transit</Badge>;
      case 'shipped': return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 border-blue-200">Shipped</Badge>;
      case 'processing': return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200">Processing</Badge>;
      case 'pending': return <Badge className="bg-gray-100 text-gray-700 hover:bg-gray-100 border-gray-200">Pending</Badge>;
      case 'failed_delivery': return <Badge variant="destructive">Delivery Failed</Badge>;
      case 'rto': return <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 border-orange-200">Returned to Origin</Badge>;
      case 'cancelled': return <Badge variant="destructive">Cancelled</Badge>;
      case 'returned': return <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100 border-teal-200">Returned</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getPaymentBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid': return <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border-green-200">Paid</Badge>;
      case 'pending': return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200">Pending</Badge>;
      case 'failed': return <Badge variant="destructive">Failed</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  // Table status: a dot + words, colour only where something needs attention
  const DOT: Record<string, { label: string; dot: string; text?: string }> = {
    pending: { label: 'To accept', dot: 'bg-amber-500', text: 'text-amber-700' },
    processing: { label: 'To ship', dot: 'bg-blue-500' },
    shipped: { label: 'Shipped', dot: 'bg-blue-500' },
    in_transit: { label: 'In transit', dot: 'bg-blue-500' },
    out_for_delivery: { label: 'Out for delivery', dot: 'bg-blue-500' },
    delivered: { label: 'Delivered', dot: 'bg-emerald-500' },
    failed_delivery: { label: 'Delivery failed', dot: 'bg-rose-500', text: 'text-rose-700' },
    rto: { label: 'Returning to seller', dot: 'bg-rose-500', text: 'text-rose-700' },
    cancelled: { label: 'Cancelled', dot: 'bg-slate-400', text: 'text-muted-foreground' },
    returned: { label: 'Returned', dot: 'bg-slate-400', text: 'text-muted-foreground' },
  };
  const dotLabel = (status: string, key: 'orders' | 'pay' = 'orders') => {
    const pay: Record<string, { label: string; dot: string; text?: string }> = {
      paid: { label: 'Paid', dot: 'bg-emerald-500' },
      pending: { label: 'Unpaid', dot: 'bg-amber-500', text: 'text-amber-700' },
      failed: { label: 'Failed', dot: 'bg-rose-500', text: 'text-rose-700' },
      refunded: { label: 'Refunded', dot: 'bg-slate-400', text: 'text-muted-foreground' },
      partially_refunded: { label: 'Part refunded', dot: 'bg-slate-400', text: 'text-muted-foreground' },
    };
    const m = (key === 'pay' ? pay : DOT)[status] || { label: status, dot: 'bg-slate-400' };
    return (
      <span className={`inline-flex items-center gap-2 text-sm whitespace-nowrap ${m.text || ''}`}>
        <span className={`h-2 w-2 rounded-full ${m.dot}`} aria-hidden />
        {m.label}
      </span>
    );
  };
  const FILTER_LABEL: Record<string, string> = {
    all: 'All orders', pending: 'To accept', processing: 'To ship', shipped: 'Shipped', in_transit: 'In transit', out_for_delivery: 'Out for delivery',
    delivered: 'Delivered', failed_delivery: 'Delivery failed', rto: 'Returning to seller', cancelled: 'Cancelled',
  };
  const from = pagination && pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const to = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;
  const firstLoad = loading && orders.length === 0;
  const refreshing = loading && orders.length > 0;
  const dim = `transition-opacity duration-200 ${refreshing ? 'opacity-60' : 'opacity-100'}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Orders</h1>
          <p className="text-sm text-gray-500 mt-1">Track and manage marketplace sales and fulfillment.</p>
        </div>
        <div className="flex items-center gap-4">
          <ExportButton
            path="/orders/export"
            fallbackName="orders.csv"
            label={activeTab === 'all' ? 'Export orders' : 'Export this tab'}
            params={{ status: activeTab === 'all' ? undefined : activeTab }}
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <StatTiles
        tiles={[
          { label: 'Total orders', value: stats?.total, hint: 'All marketplace orders', icon: StatShoppingBag, tone: 'neutral', onClick: () => handleTabChange('all'), active: activeTab === 'all' },
          { label: 'Awaiting dispatch', value: stats?.toDispatch, hint: 'Pending or processing', icon: StatClock, tone: (stats?.toDispatch ?? 0) > 0 ? 'warning' : 'neutral', onClick: () => handleTabChange('pending'), active: activeTab === 'pending' },
          { label: 'In transit', value: stats?.inTransit, hint: 'With the courier', icon: StatTruck, tone: 'info', onClick: () => handleTabChange('in_transit'), active: activeTab === 'in_transit' },
          { label: 'Delivered', value: stats?.delivered, hint: 'Reached the customer', icon: StatCheckCircle2, tone: 'success', onClick: () => handleTabChange('delivered'), active: activeTab === 'delivered' },
          { label: 'Needs attention', value: stats?.needsAttention, hint: 'Failed delivery or RTO', icon: StatTriangleAlert, tone: (stats?.needsAttention ?? 0) > 0 ? 'danger' : 'neutral', onClick: () => handleTabChange('failed_delivery'), active: activeTab === 'failed_delivery' },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order number or phone…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Select value={activeTab} onValueChange={handleTabChange}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_TABS.map((t) => <SelectItem key={t} value={t}>{FILTER_LABEL[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="relative">
          <div className={`absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-200 ${refreshing ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
            <div className="h-full w-1/3 bg-primary animate-[slide_1.1s_ease-in-out_infinite]" />
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <SortHead plain label="Order" sortKey="createdAt" sort={sort} onSort={toggleSort} className="pl-5 py-2.5 pr-6 font-medium" />
                  <SortHead plain label="Customer" sortKey="customer" sort={sort} onSort={toggleSort} className="py-2.5 pr-6 font-medium" />
                  <SortHead plain label="Amount" sortKey="finalAmount" sort={sort} onSort={toggleSort} align="right" className="py-2.5 pr-6 font-medium w-36" />
                  <SortHead plain label="Status" sortKey="status" sort={sort} onSort={toggleSort} className="py-2.5 pr-6 font-medium w-44" />
                  <SortHead plain label="Payment" sortKey="paymentStatus" sort={sort} onSort={toggleSort} className="py-2.5 pr-5 font-medium w-32" />
                </tr>
              </thead>
              <tbody className={dim}>
                {firstLoad && Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b h-14"><td colSpan={5} className="px-5"><div className="flex items-center gap-4"><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/4" /><Skeleton className="h-3 w-1/6" /></div><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3.5 w-16" /></div></td></tr>
                ))}
                {orders.map((order) => (
                  <tr key={order._id} onClick={() => setSelectedOrder(order)} className="border-b last:border-b-0 h-14 cursor-pointer hover:bg-muted/40 transition-colors">
                    <td className="pl-5 py-2 pr-6">
                      <p className="font-medium font-mono text-[13px] whitespace-nowrap">{order.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    </td>
                    <td className="py-2 pr-6">
                      <p className="whitespace-nowrap">{order.userId?.name || 'Guest user'}</p>
                      <p className="text-xs text-muted-foreground truncate max-w-[200px]">{order.userId?.email}</p>
                    </td>
                    <td className="py-2 pr-6 text-right">
                      <p className="tabular-nums">₹{Number(order.finalAmount || 0).toLocaleString('en-IN')}</p>
                      <p className="text-xs text-muted-foreground uppercase">{order.paymentMethod}</p>
                    </td>
                    <td className="py-2 pr-6">{dotLabel(order.orderStatus || 'pending')}</td>
                    <td className="py-2 pr-5">{dotLabel(order.paymentStatus || 'pending', 'pay')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`md:hidden divide-y ${dim}`}>
            {orders.map((order) => (
              <div key={order._id} onClick={() => setSelectedOrder(order)} className="px-4 py-3 space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium font-mono text-[13px] truncate">{order.orderNumber}</p>
                  <span className="tabular-nums text-sm">₹{Number(order.finalAmount || 0).toLocaleString('en-IN')}</span>
                </div>
                <p className="text-xs text-muted-foreground truncate">{order.userId?.name || 'Guest user'}</p>
                <div className="flex items-center gap-3">{dotLabel(order.orderStatus || 'pending')}<span className="text-xs">{dotLabel(order.paymentStatus || 'pending', 'pay')}</span></div>
              </div>
            ))}
          </div>

          {!firstLoad && !error && orders.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <ShoppingBag className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{debouncedSearch ? 'No orders match your search' : 'No orders here'}</p>
              <p className="text-sm text-muted-foreground mt-1">{debouncedSearch ? 'Try an order number or a phone number.' : 'Orders with this status will appear here.'}</p>
              {(debouncedSearch || activeTab !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setActiveTab('all'); }}>Show all orders</Button>}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums min-h-5">{pagination && pagination.total > 0 ? `Showing ${from}–${to} of ${pagination.total}` : ''}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-4 w-4" />Prev</Button>
            <span className="text-muted-foreground tabular-nums px-1">{pagination ? `${pagination.page} / ${Math.max(1, pagination.pages)}` : '– / –'}</span>
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page >= pagination.pages || loading} onClick={() => setPage((p) => p + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      </div>

      <Sheet open={!!selectedOrder} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          {selectedOrder && (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono text-base">#{selectedOrder.orderNumber}</SheetTitle>
              </SheetHeader>
              <div className="px-4 pb-6 space-y-6">
                <div className="flex items-center justify-between">
                  {getStatusBadge(selectedOrder.orderStatus || 'pending')}
                  <span className="text-xs text-gray-500">{new Date(selectedOrder.createdAt).toLocaleString()}</span>
                </div>

                {['pending', 'processing'].includes(selectedOrder.orderStatus) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancelOrder}
                    disabled={cancelling}
                    className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    {cancelling ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Ban className="h-4 w-4 mr-2" />}
                    Cancel order
                  </Button>
                )}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Customer</p>
                  <p className="text-sm font-medium text-gray-900">{selectedOrder.userId?.name || 'Guest User'}</p>
                  <p className="text-xs text-gray-500">{selectedOrder.userId?.email}</p>
                  {selectedOrder.userId?.phone && <p className="text-xs text-gray-500">{selectedOrder.userId.phone}</p>}
                </div>

                {selectedOrder.shippingAddress && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Shipping to</p>
                    <p className="text-sm text-gray-900 leading-relaxed">
                      {selectedOrder.shippingAddress.name}<br />
                      {selectedOrder.shippingAddress.street}, {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state} {selectedOrder.shippingAddress.zipCode}
                    </p>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Items</p>
                  <div className="space-y-2">
                    {selectedOrder.items?.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="text-gray-900">{item.productTitle} <span className="text-gray-400">× {item.quantity}</span></span>
                        <span className="font-medium text-gray-900">₹{item.total?.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-sm font-semibold pt-2 mt-2 border-t border-gray-100">
                    <span>Total</span>
                    <span>₹{selectedOrder.finalAmount?.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
                    <span>{selectedOrder.paymentMethod === 'cod' ? 'Cash on Delivery' : selectedOrder.paymentMethod}</span>
                    {getPaymentBadge(selectedOrder.paymentStatus || 'pending')}
                  </div>
                </div>

                {selectedOrder.sellerOrders && selectedOrder.sellerOrders.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                      Fulfillment {selectedOrder.sellerOrders.length > 1 ? `(${selectedOrder.sellerOrders.length} sellers)` : ''}
                    </p>
                    <div className="space-y-3">
                      {selectedOrder.sellerOrders.map((so) => (
                        <div key={so._id} className="rounded-lg border border-gray-100 p-3">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-sm font-medium text-gray-900">
                              {typeof so.seller === 'object' ? so.seller.businessName || so.seller.name : 'Seller'}
                            </span>
                            {getStatusBadge(so.status)}
                          </div>
                          {(so.awb || so.courierName || so.shippedAt) && (
                            <dl className="mt-2 grid grid-cols-[88px_1fr] gap-x-3 gap-y-1 text-xs">
                              {so.courierName && (<><dt className="text-gray-500">Courier</dt><dd className="text-gray-900">{so.courierName}</dd></>)}
                              {so.awb && (<><dt className="text-gray-500">AWB</dt><dd className="font-mono text-gray-900">{so.awb}</dd></>)}
                              {so.shippedAt && (<><dt className="text-gray-500">Shipped</dt><dd className="text-gray-900">{new Date(so.shippedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd></>)}
                              {so.deliveredAt && (<><dt className="text-gray-500">Delivered</dt><dd className="text-gray-900">{new Date(so.deliveredAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd></>)}
                              {so.pickupLocationName && (<><dt className="text-gray-500">Shipped from</dt><dd className="text-gray-900">{so.pickupLocationName}</dd></>)}
                              {so.trackingUrl && (<><dt className="text-gray-500">Tracking</dt><dd><a href={so.trackingUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Track shipment</a></dd></>)}
                            </dl>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
