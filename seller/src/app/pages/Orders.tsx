import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOrders, updateOrderStatus } from '../store/slices/ordersSlice';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { useNavigate } from 'react-router';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { AlertTriangle, Loader2, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';

// One tab per real SellerOrder status (see backend models/SellerOrder.js) so
// nothing is only reachable under "All"
const STATUS_TABS = [
  { value: 'all', label: 'All Orders' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'in_transit', label: 'In transit' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed_delivery', label: 'Failed delivery' },
  { value: 'rto', label: 'RTO' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'returned', label: 'Returned' },
];

export function Orders() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { items: orders, loading, error } = useSelector((state: RootState) => state.orders);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkAccepting, setBulkAccepting] = React.useState(false);

  React.useEffect(() => {
    dispatch(fetchOrders());
  }, [dispatch]);

  // Bulk-accept is deliberately the only bulk action here: moving a pending
  // order to 'processing' is real, low-risk, and reversible by hand
  // afterward if a seller made a mistake — unlike bulk-approving returns or
  // bulk-resolving complaints, it doesn't touch money or a customer
  // interaction that deserves individual attention, so it doesn't carry the
  // same rubber-stamping risk.
  const selectedPendingIds = [...selectedIds].filter((id) =>
    orders.some((o) => o._id === id && o.status === 'pending'),
  );

  const handleBulkAccept = async () => {
    if (!selectedPendingIds.length) return;
    setBulkAccepting(true);
    let succeeded = 0;
    const failed: string[] = [];
    for (const id of selectedPendingIds) {
      try {
        await dispatch(updateOrderStatus({ id, status: 'processing' })).unwrap();
        succeeded += 1;
      } catch {
        failed.push(id);
      }
    }
    setBulkAccepting(false);
    setSelectedIds(new Set());
    if (succeeded) toast.success(`${succeeded} order${succeeded === 1 ? '' : 's'} moved to processing`);
    if (failed.length) toast.error(`${failed.length} order${failed.length === 1 ? '' : 's'} could not be updated`);
  };

  const filterOrders = (status?: string) => {
    if (!status) return orders;
    return orders.filter((order) =>
      order.status?.toLowerCase() === status.toLowerCase()
    );
  };

  const columns = [
    {
      key: 'orderNumber',
      label: 'Order Number',
      render: (_: any, row: any) => row.order?.orderNumber || 'N/A',
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (_: any, row: any) => row.order?.userId?.name || 'Guest Customer',
    },
    {
      key: 'items',
      label: 'Items',
      render: (items: any[]) => items?.length || 0,
    },
    {
      key: 'payableAmount',
      label: 'You Receive',
      render: (amount: number) => `₹${(amount || 0).toLocaleString()}`,
    },
    {
      key: 'status',
      label: 'Status',
      render: (status: any, row: any) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={status} />
          {row.isDispatchOverdue && (
            <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
              <AlertTriangle className="h-3 w-3 mr-1" /> Ship overdue
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Order Date',
      render: (date: string) => date ? new Date(date).toLocaleDateString() : 'N/A',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Orders</h1>
        <p className="text-muted-foreground">Manage and track your orders</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/25 bg-[var(--destructive)]/5 px-4 py-3 text-sm font-medium text-[var(--destructive)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {selectedPendingIds.length > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-[var(--accent)]/25 bg-[var(--accent)]/5 px-4 py-3">
          <span className="text-sm font-medium">
            {selectedPendingIds.length} pending order{selectedPendingIds.length === 1 ? '' : 's'} selected
          </span>
          <Button size="sm" onClick={handleBulkAccept} disabled={bulkAccepting}>
            {bulkAccepting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCheck className="h-4 w-4 mr-2" />}
            Accept &amp; move to processing
          </Button>
        </div>
      )}

      <Tabs defaultValue="all" className="w-full">
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max">
            {STATUS_TABS.map((tab) => {
              const count = tab.value === 'all' ? orders.length : orders.filter((o) => o.status === tab.value).length;
              return (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                  {tab.value !== 'all' && count > 0 && (
                    <span className="ml-1.5 text-[10px] text-muted-foreground">{count}</span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        {STATUS_TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-6">
            <DataTable
              data={filterOrders(tab.value === 'all' ? undefined : tab.value)}
              columns={columns}
              loading={loading}
              onRowClick={(row) => navigate(`/orders/${row._id}`)}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              isRowSelectable={(row) => row.status === 'pending'}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
