import React from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, Loader2, PackageCheck, Search, ShoppingBag, Truck, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { ExportButton } from '../components/ExportButton';
import { StatusDot } from '../components/OrderStatus';
import { StatTiles } from '../components/StatTiles';
import { orderAPI } from '../services/endpoints';
import { useDebounced } from '../hooks/useProductPage';
import { useOrderPage } from '../hooks/useOrderPage';
import { useScreenStats } from '../hooks/useScreenStats';

// One filter drives both the tiles and the dropdown. `status` is what the API
// receives (a single status or a comma group).
const FILTERS: Record<string, { label: string; status?: string }> = {
  all: { label: 'All orders' },
  pending: { label: 'To accept', status: 'pending' },
  processing: { label: 'To ship', status: 'processing' },
  transit: { label: 'In transit', status: 'shipped,in_transit,out_for_delivery' },
  delivered: { label: 'Delivered', status: 'delivered' },
  attention: { label: 'Needs attention', status: 'failed_delivery,rto' },
  cancelled: { label: 'Cancelled', status: 'cancelled' },
  returned: { label: 'Returned', status: 'returned' },
};

const PAGE_SIZE = 20;

const EMPTY: Record<string, { title: string; body: string }> = {
  all: { title: 'No orders yet', body: 'Orders for your products will appear here.' },
  pending: { title: 'Nothing to accept', body: "You're all caught up." },
  processing: { title: 'Nothing waiting to ship', body: 'Accepted orders show up here until they ship.' },
  transit: { title: 'Nothing in transit', body: 'Shipped orders appear here until they are delivered.' },
  delivered: { title: 'No delivered orders yet', body: 'Delivered orders will be listed here.' },
  attention: { title: 'Nothing needs attention', body: 'Failed deliveries and returns-to-origin show up here.' },
  cancelled: { title: 'No cancelled orders', body: 'Cancelled orders are listed here.' },
  returned: { title: 'No returned orders', body: 'Orders refunded after a return are listed here.' },
};

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

type SortKey = 'createdAt' | 'customer' | 'items' | 'payableAmount' | 'status';
type SortDir = 'asc' | 'desc';
interface SortState { key: SortKey; dir: SortDir }
const DEFAULT_SORT: SortState = { key: 'createdAt', dir: 'desc' };
// Which way a column goes on its first click: numbers biggest-first, text A–Z,
// status "needs action first" (the workflow order). A second click reverses it,
// a third returns to the default (newest first).
const FIRST_DIR: Record<SortKey, SortDir> = { createdAt: 'desc', customer: 'asc', items: 'desc', payableAmount: 'desc', status: 'asc' };

function SortTh({ col, label, sort, onSort, align, className = '', title }: { col: SortKey; label: string; sort: SortState; onSort: (c: SortKey) => void; align?: 'right'; className?: string; title?: string }) {
  const active = sort.key === col;
  return (
    <th className={`py-2.5 pr-6 font-medium ${align === 'right' ? 'text-right' : ''} ${className}`} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(col)} title={title} className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${active ? 'text-foreground' : ''}`}>
        {label}
        {active && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
}

const StatusCell = ({ status }: { status: string }) => <StatusDot status={status} />;

function OrderSub({ o }: { o: any }) {
  return (
    <p className="text-xs text-muted-foreground">
      {shortDate(o.order?.createdAt || o.createdAt)}
      {o.isDispatchOverdue && <span className="text-[var(--destructive)] font-medium"> · ship overdue</span>}
      {(o.awb || o.courierName) && (
        <span> · {o.courierName || 'Courier'}{o.awb && <span className="font-mono"> {o.awb}</span>}</span>
      )}
    </p>
  );
}

export function Orders() {
  const navigate = useNavigate();

  const [filter, setFilter] = React.useState<keyof typeof FILTERS>('all');
  const [search, setSearch] = React.useState('');
  const [sort, setSort] = React.useState<SortState>(DEFAULT_SORT);
  const [accepting, setAccepting] = React.useState<Set<string>>(new Set());
  // Page remembered with the filters it belongs to (changing a filter reads as page 1 at once)
  const [pageState, setPageState] = React.useState({ key: '', page: 1 });

  const debouncedSearch = useDebounced(search);
  const filterKey = [filter, debouncedSearch, sort.key, sort.dir].join('|');
  const page = pageState.key === filterKey ? pageState.page : 1;
  const goPage = (n: number) => setPageState({ key: filterKey, page: n });

  const params = React.useMemo(
    () => ({ status: FILTERS[filter].status, search: debouncedSearch || undefined, sortBy: sort.key, sortOrder: sort.dir, page, limit: PAGE_SIZE }),
    [filter, debouncedSearch, sort, page]
  );
  const { data, fetching, error, reload } = useOrderPage(params);
  const orders = data?.orders ?? [];
  const pagination = data?.pagination;
  const firstLoad = !data && fetching;
  const refreshing = !!data && fetching;
  const stats = useScreenStats<{ total: number; toAccept: number; toShip: number; inTransit: number; delivered: number; issues: number; overdueDispatch: number; overdueToAccept: number; overdueToShip: number }>('seller', 'orders', data);

  // Accepting (pending → processing) is the one inline action: it's what this
  // page is mostly for, and it's low-risk and reversible by hand.
  const accept = async (ids: string[]) => {
    setAccepting((prev) => new Set([...prev, ...ids]));
    const results = await Promise.allSettled(ids.map((id) => orderAPI.updateStatus(id, 'processing')));
    setAccepting(new Set());
    const failed = results.filter((r) => r.status === 'rejected').length;
    const ok = ids.length - failed;
    if (ok) toast.success(`${ok} order${ok === 1 ? '' : 's'} accepted`);
    if (failed) toast.error(`${failed} order${failed === 1 ? '' : 's'} could not be updated`);
    reload();
  };
  const toggleSort = (key: SortKey) =>
    setSort((cur) => {
      if (cur.key !== key) return { key, dir: FIRST_DIR[key] };
      if (cur.dir === FIRST_DIR[key]) return { key, dir: FIRST_DIR[key] === 'asc' ? 'desc' : 'asc' };
      return DEFAULT_SORT;
    });
  const pendingOnPage = orders.filter((o) => o.status === 'pending').map((o) => o._id);

  const tile = (key: keyof typeof FILTERS) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });
  const from = pagination && pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const to = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;
  const dim = `transition-opacity duration-200 ${refreshing ? 'opacity-60' : 'opacity-100'}`;
  const filtersActive = !!search || filter !== 'all';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Orders</h1>
          <p className="text-muted-foreground text-sm">Accept new orders and follow them to delivery.</p>
        </div>
        <ExportButton
          path="/seller-orders/export"
          fallbackName="orders.csv"
          label="Export"
          params={{ status: FILTERS[filter].status }}
        />
      </div>

      <StatTiles
        tiles={[
          {
            label: 'To accept',
            value: stats?.toAccept,
            hint: (stats?.overdueToAccept ?? 0) > 0 ? `${stats?.overdueToAccept} past dispatch deadline` : 'New orders waiting on you',
            icon: Clock,
            tone: (stats?.overdueToAccept ?? 0) > 0 ? 'danger' : (stats?.toAccept ?? 0) > 0 ? 'warning' : 'neutral',
            ...tile('pending'),
          },
          {
            label: 'To ship',
            value: stats?.toShip,
            hint: (stats?.overdueToShip ?? 0) > 0 ? `${stats?.overdueToShip} past dispatch deadline` : 'Accepted, not yet shipped',
            icon: PackageCheck,
            tone: (stats?.overdueToShip ?? 0) > 0 ? 'danger' : 'info',
            ...tile('processing'),
          },
          { label: 'In transit', value: stats?.inTransit, hint: 'With the courier', icon: Truck, tone: 'info', ...tile('transit') },
          { label: 'Delivered', value: stats?.delivered, hint: stats ? `of ${stats.total} orders` : undefined, icon: CheckCircle2, tone: 'success', ...tile('delivered') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order number or customer…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as keyof typeof FILTERS)}>
            <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(FILTERS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filter === 'pending' && pendingOnPage.length > 1 && (
            <Button className="h-10" disabled={accepting.size > 0} onClick={() => accept(pendingOnPage)}>
              {accepting.size > 0 ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCheck className="h-4 w-4 mr-2" />}
              Accept all {pendingOnPage.length}
            </Button>
          )}
        </div>

        <div className="relative">
          <div className={`absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-200 ${refreshing ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
            <div className="h-full w-1/3 bg-[var(--accent)] animate-[slide_1.1s_ease-in-out_infinite]" />
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <SortTh col="createdAt" label="Order" sort={sort} onSort={toggleSort} className="pl-5" title="Sort by order date" />
                  <SortTh col="customer" label="Customer" sort={sort} onSort={toggleSort} />
                  <SortTh col="items" label="Items" sort={sort} onSort={toggleSort} align="right" className="w-24" />
                  <SortTh col="payableAmount" label="You receive" sort={sort} onSort={toggleSort} align="right" className="w-36" title="Sort by amount (what you receive)" />
                  <SortTh col="status" label="Status" sort={sort} onSort={toggleSort} className="w-44" title="Sort by progress — orders needing action first" />
                  <th className="py-2.5 pr-5 w-28" />
                </tr>
              </thead>
              <tbody className={dim}>
                {firstLoad &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b h-14">
                      <td colSpan={6} className="px-5">
                        <div className="flex items-center gap-4">
                          <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/4" /><Skeleton className="h-3 w-1/6" /></div>
                          <Skeleton className="h-3.5 w-24" />
                          <Skeleton className="h-3.5 w-16" />
                        </div>
                      </td>
                    </tr>
                  ))}
                {orders.map((o) => {
                  const units = (o.items || []).reduce((n: number, it: any) => n + (it.quantity || 0), 0);
                  return (
                    <tr key={o._id} onClick={() => navigate(`/orders/${o._id}`)} className="border-b last:border-b-0 h-14 cursor-pointer hover:bg-secondary/40 transition-colors">
                      <td className="pl-5 py-2 pr-6">
                        <p className="font-medium font-mono text-[13px]">{o.order?.orderNumber || 'N/A'}</p>
                        <OrderSub o={o} />
                      </td>
                      <td className="py-2 pr-6 text-muted-foreground">{o.order?.shippingAddress?.name || o.order?.userId?.name || 'Guest customer'}</td>
                      <td className="py-2 pr-6 text-right tabular-nums">{units}</td>
                      <td className="py-2 pr-6 text-right tabular-nums">{inr(o.payableAmount)}</td>
                      <td className="py-2 pr-6"><StatusCell status={o.status} /></td>
                      <td className="py-2 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                        {o.status === 'pending' && (
                          <Button size="sm" disabled={accepting.has(o._id)} onClick={() => accept([o._id])}>
                            {accepting.has(o._id) ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Accept'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={`md:hidden divide-y ${dim}`}>
            {firstLoad && Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
            ))}
            {orders.map((o) => (
              <div key={o._id} className="flex items-center gap-3 px-4 py-3" onClick={() => navigate(`/orders/${o._id}`)}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium font-mono text-[13px] truncate">{o.order?.orderNumber || 'N/A'}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {o.order?.shippingAddress?.name || 'Guest customer'} · {inr(o.payableAmount)}
                  </p>
                  {(o.awb || o.courierName) && <p className="text-xs text-muted-foreground truncate">{o.courierName || 'Courier'}{o.awb && <span className="font-mono"> {o.awb}</span>}</p>}
                  <div className="mt-1 flex items-center gap-2">
                    <StatusCell status={o.status} />
                    {o.isDispatchOverdue && <span className="text-xs text-[var(--destructive)]">· ship overdue</span>}
                  </div>
                </div>
                {o.status === 'pending' && (
                  <Button size="sm" disabled={accepting.has(o._id)} onClick={(e) => { e.stopPropagation(); accept([o._id]); }}>
                    {accepting.has(o._id) ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Accept'}
                  </Button>
                )}
              </div>
            ))}
          </div>

          {!firstLoad && !error && orders.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <ShoppingBag className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{filtersActive && search ? 'No orders match your search' : EMPTY[filter]?.title ?? 'No orders'}</p>
              <p className="text-sm text-muted-foreground mt-1">{filtersActive && search ? 'Try an order number or a customer name.' : EMPTY[filter]?.body}</p>
              {filtersActive && (
                <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all orders</Button>
              )}
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-14 text-center">
              <p className="font-medium">Couldn't load your orders</p>
              <p className="text-sm text-muted-foreground mt-1">{error}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={reload}>Try again</Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums min-h-5">{pagination && pagination.total > 0 ? `Showing ${from}–${to} of ${pagination.total}` : ''}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page <= 1 || fetching} onClick={() => goPage(Math.max(1, page - 1))}>
              <ChevronLeft className="h-4 w-4" />Prev
            </Button>
            <span className="text-muted-foreground tabular-nums px-1">{pagination ? `${pagination.page} / ${Math.max(1, pagination.pages)}` : '– / –'}</span>
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page >= pagination.pages || fetching} onClick={() => goPage(page + 1)}>
              Next<ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
