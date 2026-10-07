import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchAllReturns, processRefund, escalateReturn, ReturnCase } from '../store/slices/returnsSlice';
import { RotateCcw, CheckCircle2, AlertTriangle, Loader2, ArrowUpCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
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
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';

const STATUS_TABS: { value: string; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'requested', label: 'Requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'pickup_scheduled', label: 'Pickup Scheduled' },
  { value: 'picked_up', label: 'Picked Up' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'received', label: 'Awaiting Refund' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'rejected', label: 'Rejected' },
];

const STATUS_BADGE: Record<string, string> = {
  requested: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  pickup_scheduled: 'bg-indigo-100 text-indigo-700',
  picked_up: 'bg-indigo-100 text-indigo-700',
  in_transit: 'bg-indigo-100 text-indigo-700',
  received: 'bg-purple-100 text-purple-700',
  refunded: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

export function Returns() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: returns, loading } = useSelector((state: RootState) => state.adminReturns);
  const [tab, setTab] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [refundTarget, setRefundTarget] = useState<ReturnCase | null>(null);

  useEffect(() => {
    dispatch(fetchAllReturns({ ...(tab === 'all' ? {} : { status: tab }), ...(overdueOnly ? { overdueOnly: true } : {}) }));
  }, [dispatch, tab, overdueOnly]);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Returns &amp; Refunds</h1>
        <p className="text-sm text-gray-500 mt-1">
          Sellers review and inspect returns from their own portal — refunds are decided here, once an item
          is confirmed received.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button
          type="button"
          variant={overdueOnly ? 'default' : 'outline'}
          size="sm"
          onClick={() => setOverdueOnly((v) => !v)}
          className={overdueOnly ? 'bg-red-600 hover:bg-red-700 gap-1.5' : 'gap-1.5 text-red-600 border-red-200'}
        >
          <AlertTriangle className="h-3.5 w-3.5" /> Overdue only
        </Button>
      </div>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-blue-600" />
              Return Requests
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                  <TableHead className="font-semibold py-4">Order</TableHead>
                  <TableHead className="font-semibold">Customer</TableHead>
                  <TableHead className="font-semibold">Seller</TableHead>
                  <TableHead className="font-semibold">Amount</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold">Inspection</TableHead>
                  <TableHead className="font-semibold text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returns.map((r) => (
                  <TableRow key={r._id} className="hover:bg-gray-50/50 border-gray-100">
                    <TableCell className="text-sm font-medium text-gray-900">{r.order?.orderNumber}</TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-gray-900">{r.customer?.name}</p>
                      <p className="text-xs text-gray-500">{r.customer?.email}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">{r.seller?.businessName || r.seller?.name}</TableCell>
                    <TableCell className="font-semibold text-gray-900">₹{(r.sellerOrder?.payableAmount || 0).toLocaleString()}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge className={`${STATUS_BADGE[r.status]} border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                          {r.status.replace(/_/g, ' ')}
                        </Badge>
                        {r.isOverdue && (
                          <Badge className="bg-red-100 text-red-700 border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                            Overdue
                          </Badge>
                        )}
                        {r.escalatedAt && (
                          <Badge className="bg-orange-100 text-orange-700 border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                            Escalated
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {r.inspectionResult === 'pending' ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : (
                        <span className={`text-xs font-bold uppercase ${r.inspectionResult === 'pass' ? 'text-green-600' : 'text-red-600'}`}>
                          {r.inspectionResult}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {r.status === 'received' && (
                          <Button
                            size="sm"
                            onClick={() => setRefundTarget(r)}
                            className="h-8 gap-1.5 bg-green-600 hover:bg-green-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Process Refund
                          </Button>
                        )}
                        {r.isOverdue && !r.escalatedAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEscalate(r._id)}
                            className="h-8 gap-1.5 text-orange-600 border-orange-300 hover:bg-orange-50"
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5" /> Escalate
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {returns.length === 0 && !loading && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center">
                      <RotateCcw className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">No return requests in this view</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!refundTarget} onOpenChange={(open) => !open && setRefundTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Process Refund</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2 text-sm">
            <p className="text-gray-600">
              Refunding <span className="font-semibold">₹{(refundTarget?.sellerOrder?.payableAmount || 0).toLocaleString()}</span> to{' '}
              <span className="font-semibold">{refundTarget?.customer?.name}</span>. This reverses{' '}
              {refundTarget?.seller?.businessName || refundTarget?.seller?.name}'s ledger for this order (net of
              commission) and, if the inspection passed, restocks the item.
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
