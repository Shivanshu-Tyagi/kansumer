import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { CheckCircle2, Landmark, Loader2, PlayCircle, Wallet } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchSummaries, fetchPayouts, runSettlementCycle, markPayoutPaid } from '../store/slices/settlementSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';

const PAYOUT: Record<string, { label: string; dot: string; text?: string }> = {
  pending: { label: 'Awaiting transfer', dot: 'bg-amber-500', text: 'text-amber-700' },
  paid: { label: 'Paid', dot: 'bg-emerald-500' },
  failed: { label: 'Failed', dot: 'bg-rose-500', text: 'text-rose-700' },
};
const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function Settlements() {
  const dispatch = useDispatch<AppDispatch>();
  const { summaries, payouts, loading, running } = useSelector((state: RootState) => state.adminSettlement);
  const [markPaidTarget, setMarkPaidTarget] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState('');
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'pending'>('all');

  useEffect(() => {
    dispatch(fetchSummaries());
    dispatch(fetchPayouts());
  }, [dispatch]);

  const handleRunCycle = async () => {
    // Creates payout records for every seller with an eligible balance — worth one confirmation
    if (!window.confirm('Run a settlement cycle now? It creates a payout for every seller with an eligible balance.')) return;
    try {
      const result = await dispatch(runSettlementCycle()).unwrap();
      toast.success(result.length ? `${result.length} payout(s) created` : 'No sellers were eligible for payout yet');
    } catch (error: any) {
      toast.error(error || 'Failed to run settlement cycle');
    }
  };

  const handleMarkPaid = async () => {
    if (!markPaidTarget) return;
    try {
      await dispatch(markPayoutPaid({ id: markPaidTarget, referenceId })).unwrap();
      toast.success('Payout marked as paid');
      setMarkPaidTarget(null);
      setReferenceId('');
    } catch (error: any) {
      toast.error(error || 'Failed to update payout');
    }
  };

  const totalPending = summaries.reduce((sum, s) => sum + Math.max(0, s.pendingPayable), 0);
  const awaiting = payouts.filter((p) => p.status === 'pending').length;
  const payoutRows = payoutFilter === 'pending' ? payouts.filter((p) => p.status === 'pending') : payouts;

  const balanceCols: ListColumn<any>[] = [
    {
      key: 'seller',
      label: 'Seller',
      sortValue: (s) => String(s.seller.businessName || s.seller.name || '').toLowerCase(),
      render: (s) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[260px]">{s.seller.businessName || s.seller.name}</p>
          <p className="text-xs text-muted-foreground truncate max-w-[260px]">{s.seller.email}</p>
        </div>
      ),
    },
    { key: 'sales', label: 'Total sales', align: 'right', className: 'w-36', sortValue: (s) => s.totalSales, firstDir: 'desc', render: (s) => <span className="tabular-nums">{inr(s.totalSales)}</span> },
    { key: 'payable', label: 'Pending payable', align: 'right', className: 'w-44', sortValue: (s) => s.pendingPayable, firstDir: 'desc', render: (s) => <span className="tabular-nums font-medium">{inr(s.pendingPayable)}</span> },
  ];

  const MarkPaid = ({ p }: { p: any }) =>
    p.status === 'pending' ? <Button size="sm" onClick={() => setMarkPaidTarget(p._id)}>Mark paid</Button> : null;

  const payoutCols: ListColumn<any>[] = [
    { key: 'seller', label: 'Seller', sortValue: (p) => String(p.seller.businessName || p.seller.name || '').toLowerCase(), render: (p) => <span className="font-medium">{p.seller.businessName || p.seller.name}</span> },
    { key: 'period', label: 'Period', className: 'w-56', sortValue: (p) => new Date(p.periodEnd).getTime(), firstDir: 'desc', render: (p) => <span className="text-muted-foreground whitespace-nowrap">{day(p.periodStart)} – {day(p.periodEnd)}</span> },
    { key: 'amount', label: 'Amount', align: 'right', className: 'w-32', sortValue: (p) => p.totalPayable, firstDir: 'desc', render: (p) => <span className="tabular-nums font-medium">{inr(p.totalPayable)}</span> },
    { key: 'status', label: 'Status', className: 'w-44', sortValue: (p) => ['pending', 'failed', 'paid'].indexOf(p.status), render: (p) => <DotLabel {...(PAYOUT[p.status] || { label: p.status, dot: 'bg-slate-400' })} /> },
    { key: 'ref', label: 'Reference', className: 'w-40', sortValue: (p) => p.referenceId || '', render: (p) => <span className="font-mono text-xs text-muted-foreground">{p.referenceId || '—'}</span> },
    { key: 'actions', label: '', align: 'right', className: 'w-28', render: (p) => <MarkPaid p={p} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settlements</h1>
          <p className="text-sm text-muted-foreground mt-1">Earnings build up on delivery and wait out the holdback (see Marketplace Settings) before a cycle turns them into payouts.</p>
        </div>
        <Button onClick={handleRunCycle} disabled={running}>
          {running ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlayCircle className="h-4 w-4 mr-2" />}
          Run settlement cycle
        </Button>
      </div>

      <StatTiles
        tiles={[
          { label: 'Pending payable', value: inr(totalPending), hint: 'Across all sellers', icon: Wallet, tone: 'info' },
          { label: 'Sellers with a balance', value: summaries.filter((s) => s.pendingPayable > 0).length, hint: 'Owed something', icon: Landmark, tone: 'neutral' },
          { label: 'Awaiting transfer', value: awaiting, hint: 'Payouts to send', icon: CheckCircle2, tone: awaiting > 0 ? 'warning' : 'neutral', onClick: () => setPayoutFilter(payoutFilter === 'pending' ? 'all' : 'pending'), active: payoutFilter === 'pending' },
        ]}
      />

      <section className="rounded-xl border bg-card">
        <div className="px-5 py-4 border-b"><h2 className="font-semibold">Seller balances</h2></div>
        <SimpleDataList
          rows={summaries}
          columns={balanceCols}
          rowKey={(s) => s._id}
          loading={loading}
          mobileCard={(s) => (
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0"><p className="font-medium truncate">{s.seller.businessName || s.seller.name}</p><p className="text-xs text-muted-foreground">Sales {inr(s.totalSales)}</p></div>
              <span className="tabular-nums font-medium">{inr(s.pendingPayable)}</span>
            </div>
          )}
          empty={<div className="py-12 text-center text-sm text-muted-foreground">No settlement activity yet.</div>}
        />
      </section>

      <section className="rounded-xl border bg-card">
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3">
          <h2 className="font-semibold">Payouts{payoutFilter === 'pending' ? ' awaiting transfer' : ''}</h2>
          {payoutFilter === 'pending' && <Button size="sm" variant="ghost" onClick={() => setPayoutFilter('all')}>Show all</Button>}
        </div>
        <SimpleDataList
          rows={payoutRows}
          columns={payoutCols}
          rowKey={(p) => p._id}
          loading={loading}
          mobileCard={(p) => (
            <div className="px-4 py-3 space-y-1">
              <div className="flex items-start justify-between gap-3"><p className="font-medium truncate">{p.seller.businessName || p.seller.name}</p><span className="tabular-nums font-medium">{inr(p.totalPayable)}</span></div>
              <p className="text-xs text-muted-foreground">{day(p.periodStart)} – {day(p.periodEnd)}</p>
              <div className="flex items-center justify-between"><DotLabel {...(PAYOUT[p.status] || { label: p.status, dot: 'bg-slate-400' })} className="text-xs" /><MarkPaid p={p} /></div>
            </div>
          )}
          empty={<div className="py-12 text-center text-sm text-muted-foreground">{payoutFilter === 'pending' ? 'No payouts are waiting for a transfer.' : 'No payouts yet — run a settlement cycle once sellers have a pending balance.'}</div>}
        />
      </section>

      <Dialog open={!!markPaidTarget} onOpenChange={(open) => !open && setMarkPaidTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Confirm Payout</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <p className="text-sm text-gray-500">
              There's no live payment aggregator wired up yet — confirm this after you've actually sent the
              bank transfer, and record the reference for your own records.
            </p>
            <Label htmlFor="referenceId">Transfer Reference (optional)</Label>
            <Input
              id="referenceId"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              placeholder="e.g. UTR / NEFT reference number"
            />
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setMarkPaidTarget(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleMarkPaid}>
              Mark as Paid
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
