import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import {
  fetchAllComplaints,
  addComplaintMessage,
  escalateComplaint,
  resolveComplaint,
  Complaint,
} from '../store/slices/complaintsSlice';
import { MessageSquare, AlertTriangle, ArrowUpCircle, CheckCircle2, Send, Loader2 } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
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

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'resolved', label: 'Resolved' },
];

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-amber-100 text-amber-700',
  escalated: 'bg-red-100 text-red-700',
  resolved: 'bg-green-100 text-green-700',
};

const CATEGORY_LABEL: Record<string, string> = {
  product_quality: 'Product Quality',
  delivery_delay: 'Delivery Delay',
  wrong_item: 'Wrong Item',
  seller_unresponsive: 'Unresponsive',
  other: 'Other',
};

export function Complaints() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: complaints, loading } = useSelector((state: RootState) => state.adminComplaints);
  const [tab, setTab] = useState('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [resolution, setResolution] = useState('');

  useEffect(() => {
    dispatch(fetchAllComplaints(tab === 'all' ? {} : { status: tab }));
  }, [dispatch, tab]);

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

  const handleEscalate = async (id: string) => {
    try {
      await dispatch(escalateComplaint(id)).unwrap();
      toast.success('Complaint escalated to you');
    } catch (error: any) {
      toast.error(error || 'Failed to escalate');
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Complaints</h1>
        <p className="text-sm text-gray-500 mt-1">
          Sellers handle their own complaints first — step in here once one is overdue or escalated.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {STATUS_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-blue-600" />
              Complaints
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
                  <TableHead className="font-semibold">Category</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {complaints.map((c) => (
                  <TableRow key={c._id} className="hover:bg-gray-50/50 border-gray-100">
                    <TableCell className="text-sm font-medium text-gray-900">{c.order?.orderNumber}</TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-gray-900">{c.customer?.name}</p>
                      <p className="text-xs text-gray-500">{c.customer?.email}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">{c.seller?.businessName || c.seller?.name}</TableCell>
                    <TableCell className="text-sm text-gray-600">{CATEGORY_LABEL[c.category] || c.category}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge className={`${STATUS_BADGE[c.status]} border-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                          {c.status}
                        </Badge>
                        {c.isOverdue && (
                          <span title="Past the response SLA">
                            <AlertTriangle className="h-4 w-4 text-red-500" />
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {c.status === 'open' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEscalate(c._id)}
                            className="h-8 gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5" /> Escalate
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => { setActiveId(c._id); setResolution(c.resolution || ''); }}
                          className="h-8 gap-1.5"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> {c.status === 'resolved' ? 'View' : 'Open'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {complaints.length === 0 && !loading && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center">
                      <MessageSquare className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">No complaints in this view</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!activeId} onOpenChange={(open) => !open && setActiveId(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{active?.order?.orderNumber} — {CATEGORY_LABEL[active?.category || 'other']}</DialogTitle>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
              <div className="text-sm bg-gray-50 rounded-lg p-3 border border-gray-100">
                <p className="font-medium text-gray-900">
                  {active.customer?.name} <span className="text-gray-400 font-normal">vs</span> {active.seller?.businessName || active.seller?.name}
                </p>
                <p className="text-gray-600 mt-1">{active.description}</p>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {active.messages.map((m) => (
                  <div
                    key={m._id}
                    className={`text-sm rounded-lg p-2.5 max-w-[85%] ${
                      m.authorType === 'admin' ? 'bg-purple-50 ml-auto text-purple-900' : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-60 mb-0.5">{m.authorType}</p>
                    <p>{m.message}</p>
                  </div>
                ))}
                {active.messages.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-4">No messages yet</p>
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

                  <div className="space-y-2 pt-2 border-t border-gray-100">
                    <Label htmlFor="resolution">Resolution note</Label>
                    <Textarea
                      id="resolution"
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value)}
                      placeholder="e.g. Approved a full refund via the return flow"
                      className="min-h-[60px]"
                    />
                  </div>
                </>
              )}

              {active.status === 'resolved' && active.resolution && (
                <div className="text-sm bg-green-50 rounded-lg p-3 border border-green-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-green-700 mb-0.5">Resolution</p>
                  <p className="text-green-900">{active.resolution}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="pt-2 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setActiveId(null)}>Close</Button>
            {active?.status !== 'resolved' && (
              <Button type="button" onClick={handleResolve} className="gap-1.5 bg-green-600 hover:bg-green-700">
                <CheckCircle2 className="h-4 w-4" /> Mark Resolved
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
