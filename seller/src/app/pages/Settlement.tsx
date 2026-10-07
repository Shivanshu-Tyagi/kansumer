import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchMySettlement } from '../store/slices/settlementSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Wallet, TrendingUp, Percent, CheckCircle2, Loader2, Receipt } from 'lucide-react';

const TYPE_LABEL: Record<string, string> = {
  sale: 'Sale',
  commission: 'Platform Commission',
  refund: 'Refund',
  cancellation: 'Cancellation',
  adjustment: 'Adjustment',
};

const PAYOUT_BADGE: Record<string, string> = {
  pending: 'bg-[var(--warning)]/10 text-[var(--warning)]',
  paid: 'bg-[var(--success)]/10 text-[var(--success)]',
  failed: 'bg-[var(--destructive)]/10 text-[var(--destructive)]',
};

export function Settlement() {
  const dispatch = useDispatch<AppDispatch>();
  const { entries, payouts, summary, loading } = useSelector((state: RootState) => state.settlement);

  React.useEffect(() => {
    dispatch(fetchMySettlement());
  }, [dispatch]);

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" />
      </div>
    );
  }

  const tiles = [
    { label: 'Total Sales', value: summary?.totalSales || 0, icon: TrendingUp, color: 'text-foreground', bg: 'bg-secondary' },
    { label: 'Commission Deducted', value: summary?.totalCommission || 0, icon: Percent, color: 'text-[var(--destructive)]', bg: 'bg-[var(--destructive)]/10' },
    { label: 'Paid Out', value: summary?.totalPaid || 0, icon: CheckCircle2, color: 'text-[var(--success)]', bg: 'bg-[var(--success)]/10' },
    { label: 'Pending Payout', value: summary?.pendingPayable || 0, icon: Wallet, color: 'text-[var(--info)]', bg: 'bg-[var(--info)]/10' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Settlement</h1>
        <p className="text-muted-foreground">
          Your sales ledger and payout history. Delivered orders accrue here, and sit for a holdback period
          before an admin-run settlement cycle pays them out.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((tile) => (
          <Card key={tile.label} className="border-border shadow-sm">
            <CardContent className="p-4 flex items-center gap-4">
              <div className={`h-10 w-10 ${tile.bg} ${tile.color} rounded-lg flex items-center justify-center shrink-0`}>
                <tile.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{tile.label}</p>
                <p className={`text-xl font-bold tracking-tight ${tile.color} truncate`}>
                  ₹{Math.abs(tile.value).toLocaleString()}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-border shadow-sm overflow-hidden">
        <CardHeader className="border-b border-border bg-secondary/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Wallet className="h-4 w-4 text-[var(--info)]" />
            Payout History
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/50 hover:bg-secondary/50 border-border">
                  <TableHead className="font-semibold py-4">Period</TableHead>
                  <TableHead className="font-semibold">Amount</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold">Reference</TableHead>
                  <TableHead className="font-semibold">Paid On</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((payout) => (
                  <TableRow key={payout._id} className="hover:bg-secondary/50 border-border">
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(payout.periodStart).toLocaleDateString()} – {new Date(payout.periodEnd).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="font-semibold text-foreground">₹{payout.totalPayable.toLocaleString()}</TableCell>
                    <TableCell>
                      <Badge className={`${PAYOUT_BADGE[payout.status]} border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                        {payout.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground font-mono">{payout.referenceId || '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {payout.paidAt ? new Date(payout.paidAt).toLocaleDateString() : '—'}
                    </TableCell>
                  </TableRow>
                ))}
                {payouts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center">
                      <Wallet className="h-8 w-8 text-muted-foreground/60 mx-auto mb-3" />
                      <p className="text-muted-foreground font-medium">No payouts yet</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm overflow-hidden">
        <CardHeader className="border-b border-border bg-secondary/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[var(--info)]" />
            Ledger
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/50 hover:bg-secondary/50 border-border">
                  <TableHead className="font-semibold py-4">Order</TableHead>
                  <TableHead className="font-semibold">Type</TableHead>
                  <TableHead className="font-semibold">Amount</TableHead>
                  <TableHead className="font-semibold">Settled</TableHead>
                  <TableHead className="font-semibold">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry._id} className="hover:bg-secondary/50 border-border">
                    <TableCell className="text-sm font-medium text-foreground">
                      {entry.sellerOrder?.order?.orderNumber || 'N/A'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{TYPE_LABEL[entry.type] || entry.type}</TableCell>
                    <TableCell className={`font-semibold ${entry.amount < 0 ? 'text-[var(--destructive)]' : 'text-[var(--success)]'}`}>
                      {entry.amount < 0 ? '-' : '+'}₹{Math.abs(entry.amount).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        // An entry linked to a payout is only "Paid" once that
                        // payout itself is marked paid — until then it's batched
                        const payoutId = typeof entry.payout === 'object' ? entry.payout?._id : entry.payout;
                        const linked = payoutId ? payouts.find((p) => p._id === payoutId) : null;
                        const state = !payoutId ? 'pending' : linked?.status === 'paid' ? 'paid' : 'in-payout';
                        const label = { pending: 'Pending', 'in-payout': 'In payout', paid: 'Paid' }[state];
                        const tone = state === 'paid'
                          ? 'bg-[var(--success)]/10 text-[var(--success)]'
                          : state === 'in-payout'
                            ? 'bg-[var(--info)]/10 text-[var(--info)]'
                            : 'bg-secondary text-muted-foreground';
                        return (
                          <Badge className={`${tone} border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                            {label}
                          </Badge>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{new Date(entry.createdAt).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
                {entries.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center">
                      <Receipt className="h-8 w-8 text-muted-foreground/60 mx-auto mb-3" />
                      <p className="text-muted-foreground font-medium">No ledger entries yet — they appear once an order is delivered.</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
