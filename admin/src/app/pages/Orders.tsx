import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchOrders, cancelOrder, Order } from '../store/slices/orderSlice';
import { Eye, ShoppingBag, Truck, CheckCircle2, Clock, Loader2, IndianRupee, CreditCard, AlertTriangle, ChevronLeft, ChevronRight, Ban } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../components/ui/sheet';
import { toast } from 'sonner';

const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'rto', 'cancelled'];
const PAGE_SIZE = 20;

export function Orders() {
  const dispatch = useDispatch<AppDispatch>();
  const { orders, pagination, loading, error } = useSelector((state: RootState) => state.order);
  const [activeTab, setActiveTab] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Status tabs now drive the real server-side filter (see orderService.
  // getAllOrders' `status` param) instead of only filtering whatever ~20
  // most-recent orders happened to already be fetched — switching tabs
  // resets to page 1 of that status's own real result set.
  useEffect(() => {
    dispatch(fetchOrders({ page, limit: PAGE_SIZE, status: activeTab === 'all' ? undefined : activeTab }));
  }, [dispatch, activeTab, page]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setPage(1);
  };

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

  const orderTable = (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
            <TableHead className="font-semibold py-4">Order Details</TableHead>
            <TableHead className="font-semibold">Customer</TableHead>
            <TableHead className="font-semibold">Amount</TableHead>
            <TableHead className="font-semibold">Status</TableHead>
            <TableHead className="font-semibold">Payment</TableHead>
            <TableHead className="font-semibold text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders?.map((order) => (
            <TableRow key={order._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
              <TableCell className="py-4">
                  <p className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md inline-block mb-1">
                    #{order.orderNumber}
                  </p>
                  <p className="text-xs text-gray-500">{new Date(order.createdAt).toLocaleDateString()}</p>
              </TableCell>
              <TableCell>
                <p className="font-semibold text-gray-900 text-sm">{order.userId?.name || 'Guest User'}</p>
                <p className="text-xs text-gray-500 truncate max-w-[150px]">{order.userId?.email || 'No email'}</p>
              </TableCell>
              <TableCell>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-0.5 font-semibold text-gray-900">
                      <IndianRupee className="h-3.5 w-3.5" />
                      {order.finalAmount?.toLocaleString()}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-gray-500 uppercase tracking-wider font-medium">
                      <CreditCard className="h-3 w-3" />
                      {order.paymentMethod}
                    </div>
                  </div>
              </TableCell>
              <TableCell>
                {getStatusBadge(order.orderStatus || 'pending')}
              </TableCell>
              <TableCell>
                {getPaymentBadge(order.paymentStatus || 'pending')}
              </TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500" onClick={() => setSelectedOrder(order)}>
                  <Eye className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {orders.length === 0 && !loading && (
            <TableRow>
              <TableCell colSpan={6} className="py-12 text-center">
                <ShoppingBag className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-medium">No orders found</p>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
          <p className="text-xs text-gray-500">
            Page {pagination.page} of {pagination.pages} · {pagination.total} orders
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Orders</h1>
          <p className="text-sm text-gray-500 mt-1">Track and manage marketplace sales and fulfillment.</p>
        </div>
        {loading && (
          <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing...
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
              { label: 'On this page', value: orders.length, icon: ShoppingBag, color: 'text-gray-900', bg: 'bg-gray-100' },
              { label: 'Pending', value: orders.filter(o => o.orderStatus === 'pending').length, icon: Clock, color: 'text-amber-700', bg: 'bg-amber-100' },
              { label: 'In Transit', value: orders.filter(o => ['shipped', 'in_transit', 'out_for_delivery'].includes(o.orderStatus)).length, icon: Truck, color: 'text-blue-700', bg: 'bg-blue-100' },
              { label: 'Completed', value: orders.filter(o => o.orderStatus === 'delivered').length, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-100' }
          ].map(stat => (
            <Card key={stat.label} className="border-gray-200 shadow-sm">
              <CardContent className="p-4 flex items-center gap-4">
                <div className={`h-10 w-10 ${stat.bg} ${stat.color} rounded-lg flex items-center justify-center`}>
                  <stat.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{stat.label}</p>
                  <p className={`text-xl font-bold tracking-tight ${stat.color}`}>{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="bg-gray-100/50 p-1 rounded-xl border border-gray-200 flex flex-wrap w-full sm:w-fit h-auto gap-1">
          <TabsTrigger value="all" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">All</TabsTrigger>
          <TabsTrigger value="pending" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Pending</TabsTrigger>
          <TabsTrigger value="processing" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Processing</TabsTrigger>
          <TabsTrigger value="shipped" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Shipped</TabsTrigger>
          <TabsTrigger value="in_transit" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">In Transit</TabsTrigger>
          <TabsTrigger value="out_for_delivery" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Out for Delivery</TabsTrigger>
          <TabsTrigger value="delivered" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Delivered</TabsTrigger>
          <TabsTrigger value="failed_delivery" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Failed Delivery</TabsTrigger>
          <TabsTrigger value="rto" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">RTO</TabsTrigger>
          <TabsTrigger value="cancelled" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Cancelled</TabsTrigger>
        </TabsList>

        <Card className="border-gray-200 shadow-sm overflow-hidden outline-none">
          {orderTable}
        </Card>
      </Tabs>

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
                          {so.courierName && (
                            <p className="text-xs text-gray-500">{so.courierName} {so.trackingId ? `· ${so.trackingId}` : ''}</p>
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
