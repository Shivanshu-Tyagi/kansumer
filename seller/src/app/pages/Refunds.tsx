import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle, Hourglass, MoreVertical, PackageCheck, RotateCcw, Search, Truck, Undo2, Wallet, X, XCircle } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { fetchReturns, reviewReturn, markReturnReceived, scheduleReturnPickup, advanceReturnPickupStatus, ReturnCase } from '../store/slices/refundsSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/OrderStatus';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';

type Filter = 'all' | 'decide' | 'overdue' | 'progress' | 'received' | 'refunded' | 'rejected';
const IN_PROGRESS = ['approved', 'pickup_scheduled', 'picked_up', 'in_transit'];
const FILTERS: Record<Filter, { label: string; match: (r: ReturnCase) => boolean }> = {
  all: { label: 'All returns', match: () => true },
  decide: { label: 'To decide', match: (r) => r.status === 'requested' },
  overdue: { label: 'Overdue', match: (r) => !!r.isOverdue },
  progress: { label: 'In progress', match: (r) => IN_PROGRESS.includes(r.status) },
  received: { label: 'Received', match: (r) => r.status === 'received' },
  refunded: { label: 'Refunded', match: (r) => r.status === 'refunded' },
  rejected: { label: 'Rejected', match: (r) => r.status === 'rejected' },
};

// Colour only where the seller must act or something is late
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  requested: { label: 'To decide', dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]' },
  approved: { label: 'Approved', dot: 'bg-[var(--info)]' },
  pickup_scheduled: { label: 'Pickup scheduled', dot: 'bg-[var(--info)]' },
  picked_up: { label: 'Picked up', dot: 'bg-[var(--info)]' },
  in_transit: { label: 'On its way back', dot: 'bg-[var(--info)]' },
  received: { label: 'Awaiting refund', dot: 'bg-muted-foreground/60' },
  refunded: { label: 'Refunded', dot: 'bg-[var(--success)]' },
  rejected: { label: 'Rejected', dot: 'bg-muted-foreground/50', text: 'text-muted-foreground' },
};
const EMPTY: Record<Filter, { title: string; body: string }> = {
  all: { title: 'No returns yet', body: 'Return requests on your orders will show up here.' },
  decide: { title: 'Nothing to decide', body: "You're all caught up." },
  overdue: { title: 'Nothing overdue', body: 'Every request is within the response window.' },
  progress: { title: 'No returns in progress', body: 'Approved returns appear here until the item reaches you.' },
  received: { title: 'No returns awaiting refund', body: 'Items you have confirmed received are listed here.' },
  refunded: { title: 'No refunds yet', body: 'Completed refunds are listed here.' },
  rejected: { title: 'No rejected returns', body: 'Requests you rejected are listed here.' },
};

const inr = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const created = (r: ReturnCase) => new Date(r.createdAt).getTime();

interface ActionHandlers {
  approve: (id: string) => void;
  reject: (r: ReturnCase) => void;
  receive: (r: ReturnCase) => void;
  schedule: (id: string) => void;
  advance: (id: string, status: 'picked_up' | 'in_transit') => void;
}

/** One obvious next step per return; "Mark received" lives in a menu until it is the next step. */
function RowActions({ r, h }: { r: ReturnCase; h: ActionHandlers }) {
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  if (r.status === 'requested') {
    return (
      <div className="flex items-center justify-end gap-2">
        <Button size="sm" variant="ghost" className="text-[var(--destructive)] hover:text-[var(--destructive)]" onClick={stop(() => h.reject(r))}>
          <XCircle className="h-4 w-4 mr-1" />Reject
        </Button>
        <Button size="sm" onClick={stop(() => h.approve(r._id))}>
          <CheckCircle className="h-4 w-4 mr-1" />Approve
        </Button>
      </div>
    );
  }
  if (!IN_PROGRESS.includes(r.status)) return null;
  const next =
    r.status === 'approved' && !r.returnShipmentId ? { label: 'Schedule pickup', icon: Truck, run: () => h.schedule(r._id) }
    : r.status === 'pickup_scheduled' ? { label: 'Mark picked up', icon: Truck, run: () => h.advance(r._id, 'picked_up') }
    : r.status === 'picked_up' ? { label: 'Mark in transit', icon: Truck, run: () => h.advance(r._id, 'in_transit') }
    : { label: 'Mark received', icon: PackageCheck, run: () => h.receive(r) };
  const NextIcon = next.icon;
  const isReceive = next.label === 'Mark received';
  return (
    <div className="flex items-center justify-end gap-1">
      <Button size="sm" variant={isReceive ? 'default' : 'outline'} onClick={stop(next.run)}>
        <NextIcon className="h-4 w-4 mr-1" />{next.label}
      </Button>
      {!isReceive && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full" aria-label="More actions" onClick={(e) => e.stopPropagation()}><MoreVertical className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onClick={() => h.receive(r)}><PackageCheck className="mr-2 h-4 w-4" />Mark received</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function Refunds() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: returns, loading } = useSelector((state: RootState) => state.returns);
  const stats = useScreenStats<{ total: number; awaitingDecision: number; overdue: number; inProgress: number; refunded: number; refundedAmount: number }>('seller', 'returns', returns);

  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');
  const [rejectTarget, setRejectTarget] = React.useState<ReturnCase | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [receiveTarget, setReceiveTarget] = React.useState<ReturnCase | null>(null);
  const [inspectionNote, setInspectionNote] = React.useState('');

  React.useEffect(() => {
    dispatch(fetchReturns());
  }, [dispatch]);

  const handleApprove = async (id: string) => {
    try {
      await dispatch(reviewReturn({ id, decision: 'approved' })).unwrap();
      toast.success('Return approved — ask the customer to ship it back');
    } catch (error: any) {
      toast.error(error || 'Failed to approve return');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    try {
      await dispatch(reviewReturn({ id: rejectTarget._id, decision: 'rejected', reason: rejectReason })).unwrap();
      toast.success('Return rejected');
      setRejectTarget(null);
      setRejectReason('');
    } catch (error: any) {
      toast.error(error || 'Failed to reject return');
    }
  };

  const handleMarkReceived = async (result: 'pass' | 'fail') => {
    if (!receiveTarget) return;
    try {
      await dispatch(markReturnReceived({ id: receiveTarget._id, inspectionResult: result, note: inspectionNote })).unwrap();
      toast.success(result === 'pass' ? 'Marked received — sent to admin for refund' : 'Marked received as failed inspection');
      setReceiveTarget(null);
      setInspectionNote('');
    } catch (error: any) {
      toast.error(error || 'Failed to record inspection');
    }
  };

  const handleSchedulePickup = async (id: string) => {
    try {
      await dispatch(scheduleReturnPickup(id)).unwrap();
      toast.success('Pickup scheduled with the courier');
    } catch (error: any) {
      toast.error(error || 'Could not schedule a pickup right now — check Shiprocket is configured');
    }
  };

  const handleAdvancePickup = async (id: string, status: 'picked_up' | 'in_transit') => {
    try {
      await dispatch(advanceReturnPickupStatus({ id, status })).unwrap();
      toast.success(status === 'picked_up' ? 'Marked picked up by courier' : 'Marked in transit back to you');
    } catch (error: any) {
      toast.error(error || 'Failed to update pickup status');
    }
  };

  const handlers: ActionHandlers = {
    approve: handleApprove,
    reject: setRejectTarget,
    receive: setReceiveTarget,
    schedule: handleSchedulePickup,
    advance: handleAdvancePickup,
  };

  const term = search.trim().toLowerCase();
  const rows = returns.filter(
    (r) => FILTERS[filter].match(r) && (!term || [r.order?.orderNumber, r.customer?.name, r.reason].some((v) => String(v || '').toLowerCase().includes(term)))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<ReturnCase>[] = [
    {
      key: 'order',
      label: 'Return',
      sortValue: created,
      firstDir: 'desc',
      render: (r) => (
        <div>
          <p className="font-medium font-mono text-[13px] whitespace-nowrap">{r.order?.orderNumber || 'N/A'}</p>
          <p className="text-xs text-muted-foreground whitespace-nowrap">
            {shortDate(r.createdAt)}
            {r.isOverdue && <span className="text-[var(--destructive)] font-medium"> · overdue</span>}
          </p>
        </div>
      ),
    },
    { key: 'customer', label: 'Customer', sortValue: (r) => String(r.customer?.name || '').toLowerCase(), render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.customer?.name || 'N/A'}</span> },
    { key: 'reason', label: 'Reason', className: 'w-[22%]', sortValue: (r) => String(r.reason || '').toLowerCase(), render: (r) => <span className="text-muted-foreground line-clamp-2 min-w-[140px]" title={r.reason}>{r.reason}</span> },
    { key: 'amount', label: 'Amount', align: 'right', sortValue: (r) => r.sellerOrder?.payableAmount || 0, firstDir: 'desc', className: 'w-28', render: (r) => <span className="tabular-nums">{inr(r.sellerOrder?.payableAmount)}</span> },
    { key: 'status', label: 'Status', className: 'w-40 whitespace-nowrap', sortValue: (r) => Object.keys(STATUS).indexOf(r.status), render: (r) => <span className="whitespace-nowrap"><DotLabel s={STATUS[r.status] || { label: r.status, dot: 'bg-muted-foreground/50' }} /></span> },
    { key: 'actions', label: '', className: 'w-56', render: (r) => <RowActions r={r} h={handlers} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-1">Returns &amp; refunds</h1>
        <p className="text-muted-foreground text-sm">Decide on return requests. After you confirm an item arrived in good condition, the platform issues the refund.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'To decide', value: stats?.awaitingDecision, hint: 'Approve or reject', icon: Hourglass, tone: (stats?.awaitingDecision ?? 0) > 0 ? 'warning' : 'neutral', ...tile('decide') },
          { label: 'Overdue', value: stats?.overdue, hint: 'Past the response window', icon: AlertTriangle, tone: (stats?.overdue ?? 0) > 0 ? 'danger' : 'neutral', ...tile('overdue') },
          { label: 'In progress', value: stats?.inProgress, hint: 'Pickup and return transit', icon: Undo2, tone: 'info', ...tile('progress') },
          { label: 'Refunded', value: stats ? inr(stats.refundedAmount) : undefined, hint: stats ? `${stats.refunded} return${stats.refunded === 1 ? '' : 's'}` : undefined, icon: Wallet, tone: 'neutral', ...tile('refunded') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order, customer or reason…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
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

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(r) => r._id}
          loading={loading}
          mobileCard={(r) => (
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium font-mono text-[13px] truncate">{r.order?.orderNumber || 'N/A'}</p>
                  <p className="text-xs text-muted-foreground truncate">{r.customer?.name || 'N/A'} · {inr(r.sellerOrder?.payableAmount)}</p>
                </div>
                <DotLabel s={STATUS[r.status] || { label: r.status, dot: 'bg-muted-foreground/50' }} className="text-xs shrink-0" />
              </div>
              <p className="text-sm text-muted-foreground line-clamp-2">{r.reason}</p>
              {r.isOverdue && <p className="text-xs text-[var(--destructive)] font-medium">Overdue</p>}
              <RowActions r={r} h={handlers} />
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <RotateCcw className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No returns match your search' : EMPTY[filter].title}</p>
              <p className="text-sm text-muted-foreground mt-1">{term ? 'Try an order number or a customer name.' : EMPTY[filter].body}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all returns</Button>}
            </div>
          }
        />
      </div>

      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Reject Return Request</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <Label htmlFor="rejectReason">Reason (shown to the customer)</Label>
            <Textarea
              id="rejectReason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Outside the return window for this item"
              className="min-h-[100px]"
            />
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={handleReject}>Reject Return</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!receiveTarget} onOpenChange={(open) => !open && setReceiveTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Confirm Item Received</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <Label htmlFor="inspectionNote">Inspection Note (optional)</Label>
            <Textarea
              id="inspectionNote"
              value={inspectionNote}
              onChange={(e) => setInspectionNote(e.target.value)}
              placeholder="e.g. Item returned in original packaging, no damage"
              className="min-h-[80px]"
            />
            <p className="text-xs text-muted-foreground">
              Passing sends this to admin for refund and restocks the item. Failing keeps it out of your
              inventory and flags it for admin review.
            </p>
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => handleMarkReceived('fail')} className="text-[var(--destructive)] border-[var(--destructive)]/30">
              Failed Inspection
            </Button>
            <Button type="button" onClick={() => handleMarkReceived('pass')}>
              Passed Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
