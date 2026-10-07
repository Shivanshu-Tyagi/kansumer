import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchReturns, reviewReturn, markReturnReceived, scheduleReturnPickup, advanceReturnPickupStatus, ReturnCase } from '../store/slices/refundsSlice';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { CheckCircle, XCircle, PackageCheck, Truck, AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';

export function Refunds() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: returns, loading } = useSelector((state: RootState) => state.returns);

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

  const columns = [
    {
      key: 'order',
      label: 'Order Number',
      render: (_: any, row: ReturnCase) => row.order?.orderNumber || 'N/A',
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (_: any, row: ReturnCase) => row.customer?.name || 'N/A',
    },
    {
      key: 'sellerOrder',
      label: 'Amount',
      render: (_: any, row: ReturnCase) => `₹${(row.sellerOrder?.payableAmount || 0).toLocaleString()}`,
    },
    {
      key: 'reason',
      label: 'Reason',
      render: (reason: string) => <span className="text-sm text-muted-foreground max-w-[220px] truncate block" title={reason}>{reason}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (status: any, row: ReturnCase) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={status} />
          {row.isOverdue && (
            <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
              <AlertTriangle className="h-3 w-3 mr-1" /> Overdue
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Requested At',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (_: any, row: ReturnCase) => {
        if (row.status === 'requested') {
          return (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => { e.stopPropagation(); handleApprove(row._id); }}
                className="text-[var(--success)] border-[var(--success)]/30 hover:bg-[var(--success)]/5"
              >
                <CheckCircle className="h-4 w-4 mr-1" /> Approve
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => { e.stopPropagation(); setRejectTarget(row); }}
                className="text-[var(--destructive)] border-[var(--destructive)]/30 hover:bg-[var(--destructive)]/5"
              >
                <XCircle className="h-4 w-4 mr-1" /> Reject
              </Button>
            </div>
          );
        }
        if (['approved', 'pickup_scheduled', 'picked_up', 'in_transit'].includes(row.status)) {
          return (
            <div className="flex flex-wrap items-center gap-2">
              {row.status === 'approved' && !row.returnShipmentId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); handleSchedulePickup(row._id); }}
                  className="text-[var(--accent)] border-[var(--accent)]/30 hover:bg-[var(--accent-tint)]"
                >
                  <Truck className="h-4 w-4 mr-1" /> Schedule Pickup
                </Button>
              )}
              {row.status === 'pickup_scheduled' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); handleAdvancePickup(row._id, 'picked_up'); }}
                  className="text-[var(--accent)] border-[var(--accent)]/30 hover:bg-[var(--accent-tint)]"
                >
                  <Truck className="h-4 w-4 mr-1" /> Mark Picked Up
                </Button>
              )}
              {row.status === 'picked_up' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); handleAdvancePickup(row._id, 'in_transit'); }}
                  className="text-[var(--accent)] border-[var(--accent)]/30 hover:bg-[var(--accent-tint)]"
                >
                  <Truck className="h-4 w-4 mr-1" /> Mark In Transit
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => { e.stopPropagation(); setReceiveTarget(row); }}
                className="text-[var(--info)] border-[var(--info)]/30 hover:bg-[var(--info)]/5"
              >
                <PackageCheck className="h-4 w-4 mr-1" /> Mark Received
              </Button>
            </div>
          );
        }
        return null;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Returns &amp; Refunds</h1>
        <p className="text-muted-foreground">
          Review return requests for your orders. Once you confirm a returned item's condition, the refund
          itself is processed by the platform.
        </p>
      </div>

      <DataTable data={returns} columns={columns} loading={loading} />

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
