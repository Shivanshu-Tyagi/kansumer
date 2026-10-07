import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchSummaries, fetchPayouts, runSettlementCycle, markPayoutPaid } from '../store/slices/settlementSlice';
import { Wallet, PlayCircle, Loader2, CheckCircle2, Landmark } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';

const PAYOUT_BADGE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  paid: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
};

export function Settlements() {
  const dispatch = useDispatch<AppDispatch>();
  const { summaries, payouts, loading, running } = useSelector((state: RootState) => state.adminSettlement);
  const [markPaidTarget, setMarkPaidTarget] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState('');

  useEffect(() => {
    dispatch(fetchSummaries());
    dispatch(fetchPayouts());
  }, [dispatch]);

  const handleRunCycle = async () => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Settlements</h1>
          <p className="text-sm text-gray-500 mt-1">
            Seller earnings accrue on delivery and sit through the settlement holdback (see Marketplace
            Settings) before a cycle sweeps them into payouts.
          </p>
        </div>
        <Button onClick={handleRunCycle} disabled={running} className="gap-2">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
          Run Settlement Cycle
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-gray-200 shadow-sm">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-10 w-10 bg-blue-100 text-blue-700 rounded-lg flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Pending</p>
              <p className="text-xl font-bold tracking-tight text-blue-700">₹{totalPending.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gray-200 shadow-sm">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-10 w-10 bg-gray-100 text-gray-900 rounded-lg flex items-center justify-center">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Sellers with Balance</p>
              <p className="text-xl font-bold tracking-tight text-gray-900">{summaries.filter(s => s.pendingPayable > 0).length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gray-200 shadow-sm">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-10 w-10 bg-amber-100 text-amber-700 rounded-lg flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Payouts Awaiting Transfer</p>
              <p className="text-xl font-bold tracking-tight text-amber-700">{payouts.filter(p => p.status === 'pending').length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Wallet className="h-4 w-4 text-blue-600" />
            Seller Balances
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                  <TableHead className="font-semibold py-4">Seller</TableHead>
                  <TableHead className="font-semibold">Total Sales</TableHead>
                  <TableHead className="font-semibold">Commission</TableHead>
                  <TableHead className="font-semibold">Pending Payable</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summaries.map((s) => (
                  <TableRow key={s._id} className="hover:bg-gray-50/50 border-gray-100">
                    <TableCell>
                      <p className="font-semibold text-gray-900 text-sm">{s.seller.businessName || s.seller.name}</p>
                      <p className="text-xs text-gray-500">{s.seller.email}</p>
                    </TableCell>
                    <TableCell className="font-medium text-gray-900">₹{s.totalSales.toLocaleString()}</TableCell>
                    <TableCell className="text-red-600">-₹{Math.abs(s.totalCommission).toLocaleString()}</TableCell>
                    <TableCell className="font-semibold text-blue-700">₹{s.pendingPayable.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
                {summaries.length === 0 && !loading && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-12 text-center">
                      <Wallet className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">No settlement activity yet</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Landmark className="h-4 w-4 text-blue-600" />
            Payouts
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                  <TableHead className="font-semibold py-4">Seller</TableHead>
                  <TableHead className="font-semibold">Period</TableHead>
                  <TableHead className="font-semibold">Amount</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold">Reference</TableHead>
                  <TableHead className="font-semibold text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((payout) => (
                  <TableRow key={payout._id} className="hover:bg-gray-50/50 border-gray-100">
                    <TableCell>
                      <p className="font-semibold text-gray-900 text-sm">{payout.seller.businessName || payout.seller.name}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {new Date(payout.periodStart).toLocaleDateString()} – {new Date(payout.periodEnd).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="font-semibold text-gray-900">₹{payout.totalPayable.toLocaleString()}</TableCell>
                    <TableCell>
                      <Badge className={`${PAYOUT_BADGE[payout.status]} border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                        {payout.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-gray-500 font-mono">{payout.referenceId || '—'}</TableCell>
                    <TableCell className="text-right">
                      {payout.status === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setMarkPaidTarget(payout._id)}
                          className="h-8 gap-1.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {payouts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center">
                      <Landmark className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">No payouts yet — run a settlement cycle once sellers have a pending balance.</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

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
