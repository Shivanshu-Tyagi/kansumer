import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlarmClock, CheckCircle2, Hourglass, Inbox, LifeBuoy, Search, UserX, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { TicketPanel, Ticket, CATEGORY_LABEL, PRIORITY_LABEL, statusLabel, statusDot } from '../components/TicketPanel';
import { useScreenStats } from '../hooks/useScreenStats';
import { ticketsAPI } from '../services/api';

type Filter = 'all' | 'open' | 'overdue' | 'unassigned' | 'awaiting_seller' | 'resolved';
const FILTERS: Record<Filter, { label: string; match: (t: Ticket) => boolean }> = {
  all: { label: 'All tickets', match: () => true },
  open: { label: 'Needs a reply', match: (t) => t.status === 'open' },
  overdue: { label: 'Overdue', match: (t) => !!t.isOverdue },
  unassigned: { label: 'Unassigned', match: (t) => !t.assignedTo && (t.status === 'open' || t.status === 'awaiting_seller') },
  awaiting_seller: { label: 'Waiting on seller', match: (t) => t.status === 'awaiting_seller' },
  resolved: { label: 'Resolved or closed', match: (t) => t.status === 'resolved' || t.status === 'closed' },
};
const EMPTY: Record<Filter, string> = {
  all: 'No seller tickets yet.', open: 'Nothing is waiting for a reply.', overdue: 'Nothing is overdue.', unassigned: 'Every live ticket has an owner.', awaiting_seller: 'Nothing is waiting on a seller.', resolved: 'No resolved tickets yet.',
};
// Needs the platform first, then waiting on the seller, then finished
const STATUS_RANK: Record<string, number> = { open: 0, awaiting_seller: 1, resolved: 2, closed: 3 };
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const ago = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
  return h < 1 ? 'just now' : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
const errText = (e: any, fallback: string) => e?.response?.data?.message || fallback;

export function Tickets() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const stats = useScreenStats<{ total: number; open: number; overdue: number; unassigned: number; awaitingSeller: number; resolved: number }>('admin', 'tickets', tickets);

  const load = async () => {
    try {
      setTickets((await ticketsAPI.getAll({ limit: 200 })).data.data);
    } catch (error: any) {
      toast.error(errText(error, "Couldn't load tickets"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const replace = (t: Ticket) => setTickets((list) => list.map((x) => (x._id === t._id ? t : x)));
  const active = tickets.find((t) => t._id === activeId) || null;
  const act = async (fn: () => Promise<any>, ok?: string) => {
    try {
      replace((await fn()).data.data);
      if (ok) toast.success(ok);
    } catch (error: any) {
      toast.error(errText(error, 'Something went wrong'));
      throw error;
    }
  };

  const term = search.trim().toLowerCase();
  const rows = tickets.filter(
    (t) =>
      FILTERS[filter].match(t) &&
      (category === 'all' || t.category === category) &&
      (!term || [t.ticketNumber, t.subject, t.seller?.businessName, t.seller?.name, t.seller?.email].some((v) => String(v || '').toLowerCase().includes(term))),
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });
  const sellerName = (t: Ticket) => t.seller?.businessName || t.seller?.name || '';

  const columns: ListColumn<Ticket>[] = [
    {
      key: 'ticket',
      label: 'Ticket',
      sortValue: (t) => new Date(t.createdAt).getTime(),
      firstDir: 'desc',
      render: (t) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[340px]">{t.subject}</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono">{t.ticketNumber}</span>
            {t.isOverdue && <span className="text-destructive font-medium"> · overdue</span>}
          </p>
        </div>
      ),
    },
    { key: 'seller', label: 'Seller', sortValue: (t) => sellerName(t).toLowerCase(), render: (t) => <span className="text-muted-foreground whitespace-nowrap">{sellerName(t)}</span> },
    { key: 'category', label: 'Topic', sortValue: (t) => CATEGORY_LABEL[t.category] || t.category, render: (t) => CATEGORY_LABEL[t.category] || t.category },
    {
      key: 'priority',
      label: 'Priority',
      className: 'w-28',
      sortValue: (t) => PRIORITY_RANK[t.priority] ?? 9,
      render: (t) => <span className={t.priority === 'urgent' || t.priority === 'high' ? 'font-medium text-destructive' : 'text-muted-foreground'}>{PRIORITY_LABEL[t.priority]}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      className: 'w-44',
      sortValue: (t) => STATUS_RANK[t.status] ?? 9,
      render: (t) => (
        <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
          <span className={`h-2 w-2 rounded-full ${statusDot(t.status)}`} aria-hidden />
          {statusLabel(t.status, 'admin')}
        </span>
      ),
    },
    { key: 'owner', label: 'Owner', className: 'w-32', sortValue: (t) => (t.assignedTo?.name || '~').toLowerCase(), render: (t) => <span className="text-muted-foreground whitespace-nowrap">{t.assignedTo?.name || 'Unassigned'}</span> },
    { key: 'activity', label: 'Last activity', className: 'w-32', sortValue: (t) => new Date(t.lastActivityAt).getTime(), firstDir: 'desc', render: (t) => <span className="text-muted-foreground whitespace-nowrap">{ago(t.lastActivityAt)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-1">Seller Tickets</h1>
        <p className="text-muted-foreground text-sm">Questions sellers send to the platform. Reply, keep private notes, and resolve each one.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'Needs a reply', value: stats?.open, hint: 'Waiting for the team', icon: Inbox, tone: (stats?.open ?? 0) > 0 ? 'warning' : 'neutral', ...tile('open') },
          { label: 'Overdue', value: stats?.overdue, hint: 'No first reply in time', icon: AlarmClock, tone: (stats?.overdue ?? 0) > 0 ? 'danger' : 'neutral', ...tile('overdue') },
          { label: 'Unassigned', value: stats?.unassigned, hint: 'Nobody owns these yet', icon: UserX, tone: (stats?.unassigned ?? 0) > 0 ? 'info' : 'neutral', ...tile('unassigned') },
          { label: 'Waiting on seller', value: stats?.awaitingSeller, hint: 'We asked, they owe a reply', icon: Hourglass, tone: 'neutral', ...tile('awaiting_seller') },
          { label: 'Resolved', value: stats?.resolved, hint: stats ? `of ${stats.total} tickets` : undefined, icon: CheckCircle2, tone: 'success', ...tile('resolved') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by ticket, subject or seller…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>}
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by topic"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All topics</SelectItem>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[190px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(FILTERS) as Filter[]).map((k) => <SelectItem key={k} value={k}>{FILTERS[k].label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(t) => t._id}
          loading={loading}
          onRowClick={(t) => setActiveId(t._id)}
          mobileCard={(t) => (
            <div className="px-4 py-3">
              <p className="font-medium truncate">{t.subject}</p>
              <p className="text-xs text-muted-foreground truncate">{t.ticketNumber} · {sellerName(t)}</p>
              <p className="mt-1 inline-flex items-center gap-2 text-xs">
                <span className={`h-2 w-2 rounded-full ${statusDot(t.status)}`} aria-hidden />
                {statusLabel(t.status, 'admin')} · {ago(t.lastActivityAt)}{t.isOverdue && <span className="text-destructive"> · overdue</span>}
              </p>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <LifeBuoy className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term || category !== 'all' ? 'No tickets match your search' : EMPTY[filter]}</p>
              {(term || category !== 'all' || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setCategory('all'); setFilter('all'); }}>Show all tickets</Button>}
            </div>
          }
        />
        {tickets.length >= 200 && <p className="px-4 py-3 border-t text-xs text-muted-foreground">Showing the latest 200 tickets.</p>}
      </div>

      <TicketPanel
        ticket={active}
        viewer="admin"
        onClose={() => setActiveId(null)}
        onSend={async (message, internal) => { await act(() => ticketsAPI.addMessage(active!._id, message, internal)); }}
        onResolve={async (note) => { await act(() => ticketsAPI.resolve(active!._id, note), 'Ticket resolved'); }}
        onUpdate={async (patch) => { await act(() => ticketsAPI.update(active!._id, patch)); }}
      />
    </div>
  );
}
