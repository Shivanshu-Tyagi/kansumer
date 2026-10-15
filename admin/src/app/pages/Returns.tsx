import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { AlarmClock, AlertTriangle, ArrowUpCircle, Banknote, Hourglass, RotateCcw, Search, Undo2, X } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchAllReturns, processRefund, escalateReturn, ReturnCase } from '../store/slices/returnsSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';

type Filter = 'all' | 'requested' | 'overdue' | 'progress' | 'received' | 'refunded' | 'rejected';
const IN_PROGRESS = ['approved', 'pickup_scheduled', 'picked_up', 'in_transit'];
const FILTERS: Record<Filter, { label: string; match: (r: ReturnCase) => boolean }> = {
  all: { label: 'All returns', match: () => true },
  requested: { label: 'Awaiting seller', match: (r) => r.status === 'requested' },
  overdue: { label: 'Overdue', match: (r) => !!r.isOverdue },
  progress: { label: 'In progress', match: (r) => IN_PROGRESS.includes(r.status) },
  received: { label: 'Awaiting refund', match: (r) => r.status === 'received' },
  refunded: { label: 'Refunded', match: (r) => r.status === 'refunded' },
  rejected: { label: 'Rejected', match: (r) => r.status === 'rejected' },
};
const EMPTY: Record<Filter, string> = {
  all: 'No return requests yet.', requested: 'No requests are waiting on a seller.', overdue: 'Nothing is overdue.', progress: 'No returns are in progress.',
  received: 'Nothing is waiting for a refund decision.', refunded: 'No refunds yet.', rejected: 'No rejected returns.',
};
// Colour for what needs an admin: refund decisions and anything overdue
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  requested: { label: 'Awaiting seller', dot: 'bg-amber-500' },
  approved: { label: 'Approved', dot: 'bg-blue-500' },
  pickup_scheduled: { label: 'Pickup scheduled', dot: 'bg-blue-500' },
  picked_up: { label: 'Picked up', dot: 'bg-blue-500' },
  in_transit: { label: 'On its way back', dot: 'bg-blue-500' },
  received: { label: 'Awaiting refund', dot: 'bg-amber-500', text: 'text-amber-700' },
  refunded: { label: 'Refunded', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejected', dot: 'bg-slate-400', text: 'text-muted-foreground' },
};
const inr = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const LIMIT = 200;

export function Returns() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: returns, loading } = useSelector((state: RootState) => state.adminReturns);
  const stats = useScreenStats<{ total: number; awaitingDecision: number; overdue: number; awaitingRefund: number; refunded: number; refundedAmount: number }>('admin', 'returns', returns);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [refundTarget, setRefundTarget] = useState<ReturnCase | null>(null);

  // Everything once (up to LIMIT) — the API pages at 20 by default, which silently hid the rest
  useEffect(() => {
    dispatch(fetchAllReturns({ limit: LIMIT }));
  }, [dispatch]);

  const handleRefund = async (override: boolean) => {
    if (!refundTarget) return;
    try {
      await dispatch(processRefund({ id: refundTarget._id, override })).unwrap();
      toast.success('Refund processed');
      setRefundTarget(null);
    } catch (error: any) {
      toast.error(error || 'Failed to process refund');
    }
  };

  const handleEscalate = async (id: string) => {
    try {
      await dispatch(escalateReturn(id)).unwrap();
      toast.success('Marked as escalated — you now own this case');
    } catch (error: any) {
      toast.error(error || 'Failed to escalate return');
    }
  };

  const term = search.trim().toLowerCase();
  const rows = returns.filter(
    (r) => FILTERS[filter].match(r) && (!term || [r.order?.orderNumber, r.customer?.name, r.seller?.businessName, r.seller?.name].some((v) => String(v || '').toLowerCase().includes(term)))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const Actions = ({ r }: { r: ReturnCase }) => (
    <div className="flex items-center justify-end gap-2">
      {r.isOverdue && !r.escalatedAt && (
        <Button size="sm" variant="ghost" className="text-amber-700 hover:text-amber-800 hover:bg-amber-50" onClick={(e) => { e.stopPropagation(); handleEscalate(r._id); }}>
          <ArrowUpCircle className="h-4 w-4 mr-1" />Escalate
        </Button>
      )}
      {r.status === 'received' && (
        <Button size="sm" onClick={(e) => { e.stopPropagation(); setRefundTarget(r); }}>Process refund</Button>
      )}
    </div>
  );

  const columns: ListColumn<ReturnCase>[] = [
    {
      key: 'order',
      label: 'Return',
      sortValue: (r) => new Date(r.createdAt).getTime(),
      firstDir: 'desc',
      render: (r) => (
        <div>
          <p className="font-medium font-mono text-[13px] whitespace-nowrap">{r.order?.orderNumber}</p>
          <p className="text-xs text-muted-foreground whitespace-nowrap">
            {day(r.createdAt)}
            {r.isOverdue && <span className="text-rose-600 font-medium"> · overdue</span>}
          </p>
        </div>
      ),
    },
    { key: 'customer', label: 'Customer', sortValue: (r) => String(r.customer?.name || '').toLowerCase(), render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.customer?.name}</span> },
    { key: 'seller', label: 'Seller', sortValue: (r) => String(r.seller?.businessName || r.seller?.name || '').toLowerCase(), render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.seller?.businessName || r.seller?.name}</span> },
    { key: 'amount', label: 'Amount', align: 'right', className: 'w-28', sortValue: (r) => r.sellerOrder?.payableAmount || 0, firstDir: 'desc', render: (r) => <span className="tabular-nums">{inr(r.sellerOrder?.payableAmount)}</span> },
    {
      key: 'status',
      label: 'Status',
      className: 'w-52',
      sortValue: (r) => Object.keys(STATUS).indexOf(r.status),
      render: (r) => (
        <div>
          <DotLabel {...(STATUS[r.status] || { label: r.status, dot: 'bg-slate-400' })} />
          {(r.inspectionResult === 'pass' || r.inspectionResult === 'fail' || r.escalatedAt) && (
            <p className="text-xs text-muted-foreground mt-0.5 ml-4">
              {r.inspectionResult === 'fail' ? <span className="text-rose-600 font-medium">Failed inspection</span> : r.inspectionResult === 'pass' ? 'Passed inspection' : ''}
              {r.escalatedAt ? `${r.inspectionResult === 'pending' ? '' : ' · '}Escalated` : ''}
            </p>
          )}
        </div>
      ),
    },
    { key: 'actions', label: '', className: 'w-56', render: (r) => <Actions r={r} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Returns &amp; refunds</h1>
        <p className="text-sm text-muted-foreground mt-1">Sellers decide on returns and inspect items. You decide the refund once an item is confirmed received.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'Awaiting seller', value: stats?.awaitingDecision, hint: 'Requested, not yet decided', icon: Hourglass, tone: (stats?.awaitingDecision ?? 0) > 0 ? 'warning' : 'neutral', ...tile('requested') },
          { label: 'Overdue', value: stats?.overdue, hint: 'Seller missed the window', icon: AlarmClock, tone: (stats?.overdue ?? 0) > 0 ? 'danger' : 'neutral', ...tile('overdue') },
          { label: 'Awaiting refund', value: stats?.awaitingRefund, hint: 'Received — your decision', icon: Banknote, tone: (stats?.awaitingRefund ?? 0) > 0 ? 'warning' : 'neutral', ...tile('received') },
          { label: 'Refunded', value: stats ? inr(stats.refundedAmount) : undefined, hint: stats ? `${stats.refunded} return${stats.refunded === 1 ? '' : 's'}` : undefined, icon: Undo2, tone: 'neutral', ...tile('refunded') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order, customer or seller…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(FILTERS) as Filter[]).map((k) => <SelectItem key={k} value={k}>{FILTERS[k].label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(r) => r._id}
          loading={loading}
          mobileCard={(r) => (
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium font-mono text-[13px] truncate">{r.order?.orderNumber}</p>
                  <p className="text-xs text-muted-foreground truncate">{r.customer?.name} · {r.seller?.businessName || r.seller?.name} · {inr(r.sellerOrder?.payableAmount)}</p>
                </div>
                <DotLabel {...(STATUS[r.status] || { label: r.status, dot: 'bg-slate-400' })} className="text-xs" />
              </div>
              <Actions r={r} />
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <RotateCcw className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No returns match your search' : EMPTY[filter]}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all returns</Button>}
            </div>
          }
        />
        {returns.length >= LIMIT && <p className="px-4 py-3 border-t text-xs text-muted-foreground">Showing the latest {LIMIT} returns.</p>}
      </div>

      <Dialog open={!!refundTarget} onOpenChange={(open) => !open && setRefundTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Process Refund</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2 text-sm">
            <p className="text-gray-600">
              Refunding <span className="font-semibold">₹{(refundTarget?.sellerOrder?.payableAmount || 0).toLocaleString()}</span> to{' '}
              <span className="font-semibold">{refundTarget?.customer?.name}</span>. This reverses{' '}
              {refundTarget?.seller?.businessName || refundTarget?.seller?.name}'s ledger for this order and, if the inspection passed, restocks the item.
            </p>
            {refundTarget?.inspectionResult === 'fail' && (
              <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-100 p-3.5">
                <AlertTriangle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                <p className="text-xs text-red-800">
                  This item <strong>failed inspection</strong>{refundTarget?.inspectionNote ? `: "${refundTarget.inspectionNote}"` : ''}.
                  Refunding anyway will not restock it — only do this if you're overriding the seller's finding.
                </p>
              </div>
            )}
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button
              type="button"
              onClick={() => handleRefund(refundTarget?.inspectionResult === 'fail')}
              className={refundTarget?.inspectionResult === 'fail' ? 'bg-red-600 hover:bg-red-700' : ''}
            >
              {refundTarget?.inspectionResult === 'fail' ? 'Refund Anyway' : 'Confirm Refund'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
