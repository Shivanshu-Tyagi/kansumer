import React from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, CheckCircle2, Package, Search, Truck, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { StatusDot, ORDER_STATUS } from '../components/OrderStatus';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useOrderPage } from '../hooks/useOrderPage';
import { useScreenStats } from '../hooks/useScreenStats';

type Filter = 'all' | 'transit' | 'delivered' | 'issues';
const SHIPPED = 'shipped,in_transit,out_for_delivery,delivered,failed_delivery,rto';
const FILTERS: Record<Filter, { label: string; status: string }> = {
  all: { label: 'All shipments', status: SHIPPED },
  transit: { label: 'In transit', status: 'shipped,in_transit,out_for_delivery' },
  delivered: { label: 'Delivered', status: 'delivered' },
  issues: { label: 'Needs attention', status: 'failed_delivery,rto' },
};
const LIMIT = 100;
const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const destination = (o: any) => {
  const a = o.order?.shippingAddress;
  return a ? `${a.city}, ${a.state} ${a.zipCode}` : '—';
};

export function Shipping() {
  const navigate = useNavigate();
  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');

  // Straight from the server (this page used to read whatever orders the store
  // happened to hold, which was nothing until you had opened Orders)
  const params = React.useMemo(() => ({ status: FILTERS[filter].status, limit: LIMIT, page: 1 }), [filter]);
  const { data, fetching, error, reload } = useOrderPage(params);
  const stats = useScreenStats<{ inTransit: number; delivered: number; issues: number }>('seller', 'orders', data);

  const term = search.trim().toLowerCase();
  const rows = (data?.orders ?? []).filter(
    (o) => !term || [o.order?.orderNumber, o.awb, o.courierName, o.order?.shippingAddress?.name, destination(o)].some((v) => String(v || '').toLowerCase().includes(term))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });
  const total = stats ? stats.inTransit + stats.delivered + stats.issues : undefined;

  const columns: ListColumn<any>[] = [
    {
      key: 'order',
      label: 'Order',
      sortValue: (o) => new Date(o.updatedAt).getTime(),
      firstDir: 'desc',
      render: (o) => (
        <div>
          <p className="font-medium font-mono text-[13px] whitespace-nowrap">{o.order?.orderNumber || 'N/A'}</p>
          <p className="text-xs text-muted-foreground whitespace-nowrap">Updated {shortDate(o.updatedAt)}</p>
        </div>
      ),
    },
    {
      key: 'courier',
      label: 'Courier',
      sortValue: (o) => String(o.courierName || '').toLowerCase(),
      render: (o) =>
        o.awb || o.courierName ? (
          <div>
            <p className="whitespace-nowrap">{o.courierName || '—'}</p>
            <p className="text-xs text-muted-foreground font-mono">{o.awb || o.trackingId}</p>
          </div>
        ) : (
          <span className="text-muted-foreground">Not assigned yet</span>
        ),
    },
    { key: 'destination', label: 'Destination', sortValue: (o) => destination(o).toLowerCase(), render: (o) => <span className="text-muted-foreground block truncate max-w-[260px]" title={destination(o)}>{destination(o)}</span> },
    { key: 'status', label: 'Status', className: 'w-44', sortValue: (o) => Object.keys(ORDER_STATUS).indexOf(o.status), render: (o) => <StatusDot status={o.status} /> },
    {
      key: 'track',
      label: '',
      align: 'right',
      className: 'w-28',
      render: (o) =>
        o.trackingUrl ? (
          <a href={o.trackingUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-sm text-[var(--info)] hover:underline">Track</a>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-1">Shipping</h1>
        <p className="text-muted-foreground text-sm">Follow every parcel from pickup to delivery. To ship something new, open the order.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'In transit', value: stats?.inTransit, hint: 'With the courier', icon: Truck, tone: 'info', ...tile('transit') },
          { label: 'Delivered', value: stats?.delivered, hint: total !== undefined ? `of ${total} shipments` : undefined, icon: CheckCircle2, tone: 'success', ...tile('delivered') },
          { label: 'Needs attention', value: stats?.issues, hint: 'Failed delivery or returning', icon: AlertTriangle, tone: (stats?.issues ?? 0) > 0 ? 'danger' : 'neutral', ...tile('issues') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order, AWB, courier or city…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(FILTERS) as Filter[]).map((k) => <SelectItem key={k} value={k}>{FILTERS[k].label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {error && !data ? (
          <div className="flex flex-col items-center py-14 text-center">
            <p className="font-medium">Couldn't load your shipments</p>
            <p className="text-sm text-muted-foreground mt-1">{error}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={reload}>Try again</Button>
          </div>
        ) : (
          <SimpleDataList
            rows={rows}
            columns={columns}
            rowKey={(o) => o._id}
            loading={fetching}
            onRowClick={(o) => navigate(`/orders/${o._id}`)}
            mobileCard={(o) => (
              <div className="px-4 py-3 space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium font-mono text-[13px] truncate">{o.order?.orderNumber || 'N/A'}</p>
                  <StatusDot status={o.status} className="text-xs shrink-0" />
                </div>
                <p className="text-xs text-muted-foreground truncate">{o.courierName || 'No courier yet'}{o.awb ? ` · ${o.awb}` : ''}</p>
                <p className="text-xs text-muted-foreground truncate">{destination(o)}</p>
              </div>
            )}
            empty={
              <div className="flex flex-col items-center justify-center text-center py-14 px-4">
                <Package className="h-9 w-9 text-muted-foreground/50 mb-3" />
                <p className="font-medium">{term ? 'No shipments match your search' : 'No shipments here yet'}</p>
                <p className="text-sm text-muted-foreground mt-1">{term ? 'Try an order number, AWB or city.' : 'Orders appear here once they ship.'}</p>
                {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all shipments</Button>}
              </div>
            }
          />
        )}
        {data && data.pagination.total > LIMIT && (
          <p className="px-4 py-3 border-t text-xs text-muted-foreground">
            Showing the latest {LIMIT} of {data.pagination.total} shipments. Older ones are on the <button type="button" className="underline" onClick={() => navigate('/orders')}>Orders</button> page.
          </p>
        )}
      </div>
    </div>
  );
}
