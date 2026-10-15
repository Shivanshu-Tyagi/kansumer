import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { AlarmClock, ArrowUpCircle, CheckCircle2, MessageCircle, MessageSquare, Search, X } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchAllComplaints, addComplaintMessage, escalateComplaint, resolveComplaint, Complaint } from '../store/slices/complaintsSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { ComplaintPanel } from '../components/ComplaintPanel';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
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
const EMPTY: Record<Filter, string> = {
  all: 'No complaints yet.', open: 'No open complaints.', overdue: 'Nothing is overdue.', escalated: 'Nothing is escalated.', resolved: 'No resolved complaints yet.',
};
// Escalated = needs an admin → the only warm colour besides open
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  open: { label: 'Open', dot: 'bg-amber-500' },
  escalated: { label: 'Escalated', dot: 'bg-rose-500', text: 'text-rose-700' },
  resolved: { label: 'Resolved', dot: 'bg-emerald-500' },
};
const STATUS_RANK: Record<string, number> = { escalated: 0, open: 1, resolved: 2 };
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const LIMIT = 200;

export function Complaints() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: complaints, loading } = useSelector((state: RootState) => state.adminComplaints);
  const stats = useScreenStats<{ total: number; open: number; escalated: number; overdue: number; resolved: number }>('admin', 'complaints', complaints);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);

  // Everything once (up to LIMIT) — the API pages at 20 by default, which silently hid the rest
  useEffect(() => {
    dispatch(fetchAllComplaints({ limit: LIMIT }));
  }, [dispatch]);

  const active = complaints.find((c) => c._id === activeId) || null;

  const handleEscalate = async (id: string) => {
    try {
      await dispatch(escalateComplaint(id)).unwrap();
      toast.success('Complaint escalated to you');
    } catch (error: any) {
      toast.error(error || 'Failed to escalate');
    }
  };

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
    (c) => FILTERS[filter].match(c) && (!term || [c.order?.orderNumber, c.customer?.name, c.seller?.businessName, c.seller?.name, CATEGORY_LABEL[c.category]].some((v) => String(v || '').toLowerCase().includes(term)))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<Complaint>[] = [
    {
      key: 'order',
      label: 'Complaint',
      sortValue: (c) => new Date(c.createdAt).getTime(),
      firstDir: 'desc',
      render: (c) => (
        <div>
          <p className="font-medium font-mono text-[13px] whitespace-nowrap">{c.order?.orderNumber}</p>
          <p className="text-xs text-muted-foreground whitespace-nowrap">
            {day(c.createdAt)}
            {c.isOverdue && <span className="text-rose-600 font-medium"> · overdue</span>}
          </p>
        </div>
      ),
    },
    { key: 'customer', label: 'Customer', sortValue: (c) => String(c.customer?.name || '').toLowerCase(), render: (c) => <span className="text-muted-foreground whitespace-nowrap">{c.customer?.name}</span> },
    { key: 'seller', label: 'Seller', sortValue: (c) => String(c.seller?.businessName || c.seller?.name || '').toLowerCase(), render: (c) => <span className="text-muted-foreground whitespace-nowrap">{c.seller?.businessName || c.seller?.name}</span> },
    { key: 'category', label: 'Issue', sortValue: (c) => CATEGORY_LABEL[c.category] || c.category, render: (c) => CATEGORY_LABEL[c.category] || c.category },
    { key: 'status', label: 'Status', className: 'w-40', sortValue: (c) => STATUS_RANK[c.status] ?? 9, render: (c) => <DotLabel {...(STATUS[c.status] || { label: c.status, dot: 'bg-slate-400' })} /> },
    {
      key: 'actions',
      label: '',
      className: 'w-52',
      render: (c) => (
        <div className="flex items-center justify-end gap-2">
          {c.status === 'open' && (
            <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50" onClick={(e) => { e.stopPropagation(); handleEscalate(c._id); }}>
              <ArrowUpCircle className="h-4 w-4 mr-1" />Escalate
            </Button>
          )}
          <Button size="sm" variant={c.status === 'resolved' ? 'outline' : 'default'} onClick={(e) => { e.stopPropagation(); openComplaint(c); }}>
            {c.status === 'resolved' ? 'View' : 'Open'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Complaints</h1>
        <p className="text-sm text-muted-foreground mt-1">Sellers handle their own complaints first. Step in once one is overdue or escalated.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'Open', value: stats?.open, hint: 'With the seller', icon: MessageCircle, tone: (stats?.open ?? 0) > 0 ? 'warning' : 'neutral', ...tile('open') },
          { label: 'Overdue', value: stats?.overdue, hint: 'Seller missed the window', icon: AlarmClock, tone: (stats?.overdue ?? 0) > 0 ? 'danger' : 'neutral', ...tile('overdue') },
          { label: 'Escalated', value: stats?.escalated, hint: 'Needs the platform', icon: ArrowUpCircle, tone: (stats?.escalated ?? 0) > 0 ? 'info' : 'neutral', ...tile('escalated') },
          { label: 'Resolved', value: stats?.resolved, hint: stats ? `of ${stats.total} complaints` : undefined, icon: CheckCircle2, tone: 'success', ...tile('resolved') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order, customer, seller or issue…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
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
          rowKey={(c) => c._id}
          loading={loading}
          onRowClick={openComplaint}
          mobileCard={(c) => (
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium font-mono text-[13px] truncate">{c.order?.orderNumber}</p>
                <p className="text-xs text-muted-foreground truncate">{c.customer?.name} · {CATEGORY_LABEL[c.category] || c.category}</p>
                <div className="mt-1"><DotLabel {...(STATUS[c.status] || { label: c.status, dot: 'bg-slate-400' })} className="text-xs" /></div>
              </div>
              <Button size="sm" variant={c.status === 'resolved' ? 'outline' : 'default'} onClick={(e) => { e.stopPropagation(); openComplaint(c); }}>{c.status === 'resolved' ? 'View' : 'Open'}</Button>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <MessageSquare className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No complaints match your search' : EMPTY[filter]}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all complaints</Button>}
            </div>
          }
        />
        {complaints.length >= LIMIT && <p className="px-4 py-3 border-t text-xs text-muted-foreground">Showing the latest {LIMIT} complaints.</p>}
      </div>

      <ComplaintPanel
        complaint={active}
        viewer="admin"
        categoryLabel={CATEGORY_LABEL}
        onClose={() => setActiveId(null)}
        onSend={sendReply}
        onResolve={resolveActive}
        onEscalate={() => handleEscalate(activeId!)}
        quickReplies={['We’ve contacted the seller about this.','Could you share a photo of the item?']}
      />
    </div>
  );
}
