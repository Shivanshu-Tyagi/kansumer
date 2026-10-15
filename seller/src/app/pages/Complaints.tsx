import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { AlertTriangle, ArrowUpCircle, CheckCircle2, MessageCircle, MessageSquare, Search, X } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { fetchComplaints, addComplaintMessage, resolveComplaint, Complaint } from '../store/slices/complaintsSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { ComplaintPanel } from '../components/ComplaintPanel';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/OrderStatus';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';

const CATEGORY_LABEL: Record<string, string> = {
  product_quality: 'Product quality',
  delivery_delay: 'Delivery delay',
  wrong_item: 'Wrong item',
  seller_unresponsive: 'Unresponsive',
  other: 'Other',
};

type Filter = 'all' | 'open' | 'overdue' | 'escalated' | 'resolved';
const FILTERS: Record<Filter, { label: string; match: (c: Complaint) => boolean }> = {
  all: { label: 'All complaints', match: () => true },
  open: { label: 'Open', match: (c) => c.status === 'open' },
  overdue: { label: 'Overdue', match: (c) => !!c.isOverdue },
  escalated: { label: 'Escalated', match: (c) => c.status === 'escalated' },
  resolved: { label: 'Resolved', match: (c) => c.status === 'resolved' },
};
const EMPTY: Record<Filter, { title: string; body: string }> = {
  all: { title: 'No complaints', body: 'Customer complaints about your orders will appear here.' },
  open: { title: 'No open complaints', body: "You're all caught up." },
  overdue: { title: 'Nothing overdue', body: 'Every complaint is within the response window.' },
  escalated: { title: 'Nothing escalated', body: 'Complaints the platform has taken over are listed here.' },
  resolved: { title: 'No resolved complaints yet', body: 'Resolved complaints are listed here.' },
};

// Colour only for what needs a reply; resolved is calm, escalated is informational
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  open: { label: 'Open', dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]' },
  escalated: { label: 'Escalated', dot: 'bg-[var(--info)]' },
  resolved: { label: 'Resolved', dot: 'bg-[var(--success)]' },
};
const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const raised = (c: Complaint) => new Date(c.createdAt).getTime();
const STATUS_RANK: Record<string, number> = { open: 0, escalated: 1, resolved: 2 };

export function Complaints() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: complaints, loading } = useSelector((state: RootState) => state.complaints);
  const stats = useScreenStats<{ total: number; open: number; escalated: number; overdue: number; resolved: number }>('seller', 'complaints', complaints);
  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');
  const [activeId, setActiveId] = React.useState<string | null>(null);

  React.useEffect(() => {
    dispatch(fetchComplaints());
  }, [dispatch]);

  const active = complaints.find((c) => c._id === activeId) || null;

  const sendReply = async (message: string) => {
    try {
      await dispatch(addComplaintMessage({ id: activeId!, message })).unwrap();
    } catch (error: any) {
      toast.error(error || 'Failed to send message');
      throw error;
    }
  };

  const resolveActive = async (resolution: string) => {
    try {
      await dispatch(resolveComplaint({ id: activeId!, resolution })).unwrap();
      toast.success('Complaint resolved');
    } catch (error: any) {
      toast.error(error || 'Failed to resolve complaint');
    }
  };

  const openComplaint = (c: Complaint) => setActiveId(c._id);
  const term = search.trim().toLowerCase();
  const rows = complaints.filter(
    (c) => FILTERS[filter].match(c) && (!term || [c.order?.orderNumber, c.customer?.name, CATEGORY_LABEL[c.category] || c.category].some((v) => String(v || '').toLowerCase().includes(term)))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<Complaint>[] = [
    {
      key: 'order',
      label: 'Complaint',
      sortValue: raised,
      firstDir: 'desc',
      render: (c) => (
        <div>
          <p className="font-medium font-mono text-[13px] whitespace-nowrap">{c.order?.orderNumber || 'N/A'}</p>
          <p className="text-xs text-muted-foreground whitespace-nowrap">
            {shortDate(c.createdAt)}
            {c.isOverdue && <span className="text-[var(--destructive)] font-medium"> · overdue</span>}
          </p>
        </div>
      ),
    },
    { key: 'customer', label: 'Customer', sortValue: (c) => String(c.customer?.name || '').toLowerCase(), render: (c) => <span className="text-muted-foreground whitespace-nowrap">{c.customer?.name || 'N/A'}</span> },
    { key: 'category', label: 'Issue', sortValue: (c) => CATEGORY_LABEL[c.category] || c.category, render: (c) => CATEGORY_LABEL[c.category] || c.category },
    { key: 'status', label: 'Status', className: 'w-44', sortValue: (c) => STATUS_RANK[c.status] ?? 9, render: (c) => <DotLabel s={STATUS[c.status] || { label: c.status, dot: 'bg-muted-foreground/50' }} /> },
    {
      key: 'actions',
      label: '',
      className: 'w-36',
      align: 'right',
      render: (c) => (
        <Button size="sm" variant={c.status === 'resolved' ? 'outline' : 'default'} onClick={(e) => { e.stopPropagation(); openComplaint(c); }}>
          <MessageSquare className="h-3.5 w-3.5 mr-1.5" />{c.status === 'resolved' ? 'View' : 'Respond'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-1">Complaints</h1>
        <p className="text-muted-foreground text-sm">Reply to customers about their orders, and resolve each complaint once it's sorted.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'Open', value: stats?.open, hint: 'Waiting for your reply', icon: MessageCircle, tone: (stats?.open ?? 0) > 0 ? 'warning' : 'neutral', ...tile('open') },
          { label: 'Overdue', value: stats?.overdue, hint: 'Past the response window', icon: AlertTriangle, tone: (stats?.overdue ?? 0) > 0 ? 'danger' : 'neutral', ...tile('overdue') },
          { label: 'Escalated', value: stats?.escalated, hint: 'Handled by the platform', icon: ArrowUpCircle, tone: 'info', ...tile('escalated') },
          { label: 'Resolved', value: stats?.resolved, hint: stats ? `of ${stats.total} complaints` : undefined, icon: CheckCircle2, tone: 'success', ...tile('resolved') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order, customer or issue…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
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
          rowKey={(c) => c._id}
          loading={loading}
          onRowClick={openComplaint}
          mobileCard={(c) => (
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium font-mono text-[13px] truncate">{c.order?.orderNumber || 'N/A'}</p>
                <p className="text-xs text-muted-foreground truncate">{c.customer?.name || 'N/A'} · {CATEGORY_LABEL[c.category] || c.category}</p>
                <div className="mt-1 flex items-center gap-2">
                  <DotLabel s={STATUS[c.status] || { label: c.status, dot: 'bg-muted-foreground/50' }} className="text-xs" />
                  {c.isOverdue && <span className="text-xs text-[var(--destructive)]">· overdue</span>}
                </div>
              </div>
              <Button size="sm" variant={c.status === 'resolved' ? 'outline' : 'default'} onClick={(e) => { e.stopPropagation(); openComplaint(c); }}>{c.status === 'resolved' ? 'View' : 'Respond'}</Button>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <MessageCircle className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No complaints match your search' : EMPTY[filter].title}</p>
              <p className="text-sm text-muted-foreground mt-1">{term ? 'Try an order number or a customer name.' : EMPTY[filter].body}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all complaints</Button>}
            </div>
          }
        />
      </div>

      <ComplaintPanel
        complaint={active}
        viewer="seller"
        categoryLabel={CATEGORY_LABEL}
        onClose={() => setActiveId(null)}
        onSend={sendReply}
        onResolve={resolveActive}
        
        quickReplies={['Thanks for flagging this, I’m looking into it.','Sorry about this. A replacement is on the way.','Could you share a photo of the item?']}
      />
    </div>
  );
}
