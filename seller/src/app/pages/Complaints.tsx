import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchComplaints, addComplaintMessage, resolveComplaint, Complaint } from '../store/slices/complaintsSlice';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { AlertTriangle, MessageSquare, Send, CheckCircle2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';

const CATEGORY_LABEL: Record<string, string> = {
  product_quality: 'Product Quality',
  delivery_delay: 'Delivery Delay',
  wrong_item: 'Wrong Item',
  seller_unresponsive: 'Unresponsive',
  other: 'Other',
};

export function Complaints() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: complaints, loading } = useSelector((state: RootState) => state.complaints);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [reply, setReply] = React.useState('');
  const [resolution, setResolution] = React.useState('');

  React.useEffect(() => {
    dispatch(fetchComplaints());
  }, [dispatch]);

  const active = complaints.find((c) => c._id === activeId) || null;

  const handleSendReply = async () => {
    if (!activeId || !reply.trim()) return;
    try {
      await dispatch(addComplaintMessage({ id: activeId, message: reply })).unwrap();
      setReply('');
    } catch (error: any) {
      toast.error(error || 'Failed to send message');
    }
  };

  const handleResolve = async () => {
    if (!activeId) return;
    try {
      await dispatch(resolveComplaint({ id: activeId, resolution })).unwrap();
      toast.success('Complaint resolved');
      setActiveId(null);
      setResolution('');
    } catch (error: any) {
      toast.error(error || 'Failed to resolve complaint');
    }
  };

  const columns = [
    {
      key: 'order',
      label: 'Order Number',
      render: (_: any, row: Complaint) => row.order?.orderNumber || 'N/A',
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (_: any, row: Complaint) => row.customer?.name || 'N/A',
    },
    {
      key: 'category',
      label: 'Category',
      render: (category: string) => CATEGORY_LABEL[category] || category,
    },
    {
      key: 'status',
      label: 'Status',
      render: (status: any, row: Complaint) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={status} />
          {row.isOverdue && (
            <span title="Past the response SLA">
              <AlertTriangle className="h-4 w-4 text-[var(--destructive)]" />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Raised At',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (_: any, row: Complaint) => (
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); setActiveId(row._id); setResolution(row.resolution || ''); }}
          className="gap-1.5"
        >
          <MessageSquare className="h-3.5 w-3.5" /> {row.status === 'resolved' ? 'View' : 'Respond'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Complaints</h1>
        <p className="text-muted-foreground">Customer complaints against your orders. Reply here, or resolve once sorted out.</p>
      </div>

      <DataTable data={complaints} columns={columns} loading={loading} />

      <Dialog open={!!activeId} onOpenChange={(open) => !open && setActiveId(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{active?.order?.orderNumber} — {CATEGORY_LABEL[active?.category || 'other']}</DialogTitle>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
              <div className="text-sm bg-secondary/50 rounded-lg p-3 border border-border">
                <p className="font-medium text-foreground">{active.customer?.name}</p>
                <p className="text-muted-foreground mt-1">{active.description}</p>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {active.messages.map((m) => (
                  <div
                    key={m._id}
                    className={`text-sm rounded-lg p-2.5 max-w-[85%] ${
                      m.authorType === 'seller' ? 'bg-[var(--info)]/5 ml-auto text-[var(--info)]' : 'bg-secondary text-foreground'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-60 mb-0.5">{m.authorType}</p>
                    <p>{m.message}</p>
                  </div>
                ))}
                {active.messages.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">No messages yet</p>
                )}
              </div>

              {active.status !== 'resolved' && (
                <>
                  <div className="flex gap-2">
                    <Textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Type a reply..."
                      className="min-h-[60px]"
                    />
                    <Button type="button" size="icon" onClick={handleSendReply} className="shrink-0 self-end">
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-border">
                    <Label htmlFor="resolution">Resolution note</Label>
                    <Textarea
                      id="resolution"
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value)}
                      placeholder="e.g. Issued a partial refund via the return flow"
                      className="min-h-[60px]"
                    />
                  </div>
                </>
              )}

              {active.status === 'resolved' && active.resolution && (
                <div className="text-sm bg-[var(--success)]/5 rounded-lg p-3 border border-[var(--success)]/20">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--success)] mb-0.5">Resolution</p>
                  <p className="text-[var(--success)]">{active.resolution}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="pt-2 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setActiveId(null)}>Close</Button>
            {active?.status !== 'resolved' && (
              <Button type="button" onClick={handleResolve} className="gap-1.5 bg-[var(--success)] hover:bg-[var(--success)]">
                <CheckCircle2 className="h-4 w-4" /> Mark Resolved
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
