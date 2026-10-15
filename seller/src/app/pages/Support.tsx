import React from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Clock, LifeBuoy, MessageCircleReply, Plus, Search, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '../components/ui/dialog';
import { StatTiles } from '../components/StatTiles';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { TicketPanel, Ticket, CATEGORY_LABEL, statusLabel, statusDot } from '../components/TicketPanel';
import { useScreenStats } from '../hooks/useScreenStats';
import { orderAPI, productAPI, ticketsAPI } from '../services/endpoints';

type Filter = 'all' | 'awaiting_seller' | 'open' | 'resolved';
const FILTERS: Record<Filter, { label: string; match: (t: Ticket) => boolean }> = {
  all: { label: 'All tickets', match: () => true },
  awaiting_seller: { label: 'Needs your reply', match: (t) => t.status === 'awaiting_seller' },
  open: { label: 'Waiting for admin reply', match: (t) => t.status === 'open' },
  resolved: { label: 'Resolved or closed', match: (t) => t.status === 'resolved' || t.status === 'closed' },
};
const RANK: Record<string, number> = { awaiting_seller: 0, open: 1, resolved: 2, closed: 3 };
const ago = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
  return h < 1 ? 'just now' : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
const errText = (e: any, fallback: string) => e?.response?.data?.message || fallback;

const NONE = '__none';
const EMPTY_FORM = { category: '', subject: '', description: '', priority: 'normal', relatedOrderId: NONE, relatedProductId: NONE };

/** The form for a new ticket. Module-level so typing never remounts the inputs. */
function NewTicketDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (t: Ticket) => void }) {
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [orders, setOrders] = React.useState<any[]>([]);
  const [products, setProducts] = React.useState<any[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [attempted, setAttempted] = React.useState(false);

  // Orders and products are only offered once the form is opened
  React.useEffect(() => {
    if (!open) return;
    setForm(EMPTY_FORM);
    setAttempted(false);
    orderAPI.getAll({ limit: 50 }).then((r: any) => setOrders(r.data?.data?.orders || r.data?.orders || [])).catch(() => {});
    productAPI.getAll({ limit: 100, isActive: 'all' }).then((r: any) => setProducts(r.data?.data?.products || r.data?.products || [])).catch(() => {});
  }, [open]);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const problems: Record<string, string> = {};
  if (!form.category) problems.category = 'Choose what this is about';
  if (form.subject.trim().length < 5) problems.subject = 'Give it a short subject (at least 5 characters)';
  if (form.description.trim().length < 10) problems.description = 'Tell us a bit more (at least 10 characters)';
  const err = (k: string) => (attempted ? problems[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (Object.keys(problems).length) return;
    setSaving(true);
    try {
      const res = await ticketsAPI.create({
        category: form.category,
        subject: form.subject.trim(),
        description: form.description.trim(),
        priority: form.priority,
        ...(form.relatedOrderId !== NONE ? { relatedOrderId: form.relatedOrderId } : {}),
        ...(form.relatedProductId !== NONE ? { relatedProductId: form.relatedProductId } : {}),
      });
      toast.success(`Ticket ${res.data.data.ticketNumber} raised. We'll reply soon.`);
      onCreated(res.data.data);
      onOpenChange(false);
    } catch (error: any) {
      toast.error(errText(error, 'Could not raise the ticket'));
    } finally {
      setSaving(false);
    }
  };

  const Err = ({ k }: { k: string }) => (err(k) ? <p role="alert" className="text-xs text-[var(--destructive)]">{err(k)}</p> : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Raise a ticket</DialogTitle>
          <DialogDescription>Ask the admin about payouts, orders, your listings or your account. We usually reply within a day.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="t-category">What is it about?</Label>
            <Select value={form.category} onValueChange={(v) => set({ category: v })}>
              <SelectTrigger id="t-category" aria-invalid={!!err('category')}><SelectValue placeholder="Choose a topic" /></SelectTrigger>
              <SelectContent>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
            <Err k="category" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="t-subject">Subject</Label>
            <Input id="t-subject" maxLength={140} value={form.subject} onChange={(e) => set({ subject: e.target.value })} placeholder="e.g. Payout for last week has not arrived" aria-invalid={!!err('subject')} />
            <Err k="subject" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="t-description">Details</Label>
            <Textarea id="t-description" rows={5} maxLength={3000} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What happened, and what did you expect? Include dates, amounts or error messages." aria-invalid={!!err('description')} />
            <Err k="description" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="t-order">Related order <span className="font-normal text-muted-foreground">optional</span></Label>
              <Select value={form.relatedOrderId} onValueChange={(v) => set({ relatedOrderId: v })}>
                <SelectTrigger id="t-order"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {orders.map((o) => <SelectItem key={o._id} value={o._id}>{o.order?.orderNumber || o._id}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="t-product">Related product <span className="font-normal text-muted-foreground">optional</span></Label>
              <Select value={form.relatedProductId} onValueChange={(v) => set({ relatedProductId: v })}>
                <SelectTrigger id="t-product"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {products.map((p) => <SelectItem key={p._id} value={p._id}>{p.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="t-priority">How urgent is it?</Label>
            <Select value={form.priority} onValueChange={(v) => set({ priority: v })}>
              <SelectTrigger id="t-priority"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low, a question</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="high">High, it is blocking my sales</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Sending…' : 'Raise ticket'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Support() {
  const [tickets, setTickets] = React.useState<Ticket[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const stats = useScreenStats<{ total: number; open: number; awaitingSeller: number; resolved: number }>('seller', 'tickets', tickets);

  const load = React.useCallback(async () => {
    try {
      setTickets((await ticketsAPI.list()).data.data);
    } catch (error: any) {
      toast.error(errText(error, "Couldn't load your tickets"));
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const replace = (t: Ticket) => setTickets((list) => (list.some((x) => x._id === t._id) ? list.map((x) => (x._id === t._id ? t : x)) : [t, ...list]));
  const active = tickets.find((t) => t._id === activeId) || null;
  const act = (fn: () => Promise<any>, ok?: string) => async () => {
    try {
      replace((await fn()).data.data);
      if (ok) toast.success(ok);
    } catch (error: any) {
      toast.error(errText(error, 'Something went wrong'));
      throw error;
    }
  };

  const term = search.trim().toLowerCase();
  const rows = tickets.filter((t) => FILTERS[filter].match(t) && (!term || [t.ticketNumber, t.subject, CATEGORY_LABEL[t.category]].some((v) => String(v || '').toLowerCase().includes(term))));
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<Ticket>[] = [
    {
      key: 'ticket',
      label: 'Ticket',
      sortValue: (t) => new Date(t.createdAt).getTime(),
      firstDir: 'desc',
      render: (t) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[360px]">{t.subject}</p>
          <p className="text-xs text-muted-foreground font-mono">{t.ticketNumber}</p>
        </div>
      ),
    },
    { key: 'category', label: 'Topic', sortValue: (t) => CATEGORY_LABEL[t.category] || t.category, render: (t) => <span className="text-muted-foreground">{CATEGORY_LABEL[t.category] || t.category}</span> },
    {
      key: 'status',
      label: 'Status',
      className: 'w-44',
      sortValue: (t) => RANK[t.status] ?? 9,
      render: (t) => (
        <span className={`inline-flex items-center gap-2 text-sm whitespace-nowrap ${t.status === 'awaiting_seller' ? 'font-medium' : ''}`}>
          <span className={`h-2 w-2 rounded-full ${statusDot(t.status)}`} aria-hidden />
          {statusLabel(t.status, 'seller')}
        </span>
      ),
    },
    { key: 'activity', label: 'Last activity', className: 'w-36', sortValue: (t) => new Date(t.lastActivityAt).getTime(), firstDir: 'desc', render: (t) => <span className="text-muted-foreground whitespace-nowrap">{ago(t.lastActivityAt)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Support</h1>
          <p className="text-muted-foreground text-sm">Questions for the admin about payouts, orders, listings or your account.</p>
        </div>
        <Button onClick={() => setCreating(true)} className="gap-1.5"><Plus className="h-4 w-4" />Raise a ticket</Button>
      </div>

      <StatTiles
        tiles={[
          { label: 'Needs your reply', value: stats?.awaitingSeller, hint: 'The admin is waiting on you', icon: MessageCircleReply, tone: (stats?.awaitingSeller ?? 0) > 0 ? 'warning' : 'neutral', ...tile('awaiting_seller') },
          { label: 'Waiting for admin reply', value: stats?.open, hint: 'You are waiting on the admin', icon: Clock, tone: 'info', ...tile('open') },
          { label: 'Resolved', value: stats?.resolved, hint: stats ? `of ${stats.total} tickets` : undefined, icon: CheckCircle2, tone: 'success', ...tile('resolved') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by ticket number or subject…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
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
              <p className="text-xs text-muted-foreground truncate">{t.ticketNumber} · {CATEGORY_LABEL[t.category] || t.category}</p>
              <p className="mt-1 inline-flex items-center gap-2 text-xs">
                <span className={`h-2 w-2 rounded-full ${statusDot(t.status)}`} aria-hidden />
                {statusLabel(t.status, 'seller')} · {ago(t.lastActivityAt)}
              </p>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <LifeBuoy className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term || filter !== 'all' ? 'No tickets match' : 'No tickets yet'}</p>
              <p className="text-sm text-muted-foreground mt-1">{term || filter !== 'all' ? 'Try a different search or filter.' : 'Stuck on something? Raise a ticket and the admin will help.'}</p>
              {term || filter !== 'all' ? <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all tickets</Button> : <Button size="sm" className="mt-4" onClick={() => setCreating(true)}>Raise a ticket</Button>}
            </div>
          }
        />
      </div>

      <NewTicketDialog open={creating} onOpenChange={setCreating} onCreated={(t) => { replace(t); setActiveId(t._id); }} />

      <TicketPanel
        ticket={active}
        viewer="seller"
        onClose={() => setActiveId(null)}
        onSend={async (message) => { await act(() => ticketsAPI.addMessage(active!._id, message))(); }}
        onCloseTicket={act(() => ticketsAPI.close(active!._id), 'Ticket closed')}
        onReopen={async (reason) => { await act(() => ticketsAPI.reopen(active!._id, reason), 'Ticket reopened')(); }}
      />
    </div>
  );
}
