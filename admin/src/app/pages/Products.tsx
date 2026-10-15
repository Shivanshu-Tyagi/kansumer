import { SortHead } from '../components/SortHeader';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, PackageSearch, RefreshCw, Search, ShieldAlert, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Skeleton } from '../components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { CATEGORIES } from '../data/categories';
import { productAPI } from '../services/api';
import { ExportButton } from '../components/ExportButton';
import { getImageUrl } from '../utils/imageHelper';
import { useDebounced, useModerationCounts, useProductPage } from '../hooks/useProductPage';

type Status = 'pending' | 'approved' | 'rejected' | 'blocked';

const PAGE_SIZE = 20;

const SORTS: Record<string, { label: string; sortBy: string; sortOrder: 'asc' | 'desc' }> = {
  newest: { label: 'Newest first', sortBy: 'createdAt', sortOrder: 'desc' },
  oldest: { label: 'Oldest first (review backlog)', sortBy: 'createdAt', sortOrder: 'asc' },
  priceAsc: { label: 'Price: low to high', sortBy: 'price', sortOrder: 'asc' },
  priceDesc: { label: 'Price: high to low', sortBy: 'price', sortOrder: 'desc' },
  stockAsc: { label: 'Stock: low to high', sortBy: 'stock', sortOrder: 'asc' },
  titleAsc: { label: 'Name A–Z', sortBy: 'title', sortOrder: 'asc' },
  titleDesc: { label: 'Name Z–A', sortBy: 'title', sortOrder: 'desc' },
  sellerAsc: { label: 'Seller A–Z', sortBy: 'seller', sortOrder: 'asc' },
  sellerDesc: { label: 'Seller Z–A', sortBy: 'seller', sortOrder: 'desc' },
};

// Column header → [first click, second click]; a third click returns to "newest first".
// Same entries as the dropdown, so the two stay in sync.
const HEADER_SORTS: Record<string, [string, string]> = {
  title: ['titleAsc', 'titleDesc'],
  seller: ['sellerAsc', 'sellerDesc'],
  price: ['priceAsc', 'priceDesc'],
  waiting: ['oldest', 'newest'],
};

const STATUS_TILES: { key: Status; label: string; hint: string; icon: typeof Clock; tone: string; ring: string }[] = [
  { key: 'pending', label: 'Awaiting review', hint: 'Needs a decision', icon: Clock, tone: 'text-amber-600 bg-amber-50', ring: 'ring-amber-400' },
  { key: 'approved', label: 'Live', hint: 'Visible to customers', icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50', ring: 'ring-emerald-400' },
  { key: 'rejected', label: 'Rejected', hint: 'Seller can fix & resubmit', icon: XCircle, tone: 'text-rose-600 bg-rose-50', ring: 'ring-rose-400' },
  { key: 'blocked', label: 'Blocked', hint: 'Taken down by admin', icon: ShieldAlert, tone: 'text-slate-700 bg-slate-100', ring: 'ring-slate-400' },
];

const QUICK_REASONS = [
  'Images are unclear or do not match the product',
  'Wrong category selected',
  'Description is misleading or incomplete',
  'Pricing looks incorrect',
  'Prohibited or restricted item',
];

const EMPTY_COPY: Record<Status, { title: string; body: string }> = {
  pending: { title: 'Nothing waiting for review', body: 'New seller listings will show up here for approval.' },
  approved: { title: 'No live products match', body: 'Try a different search or category.' },
  rejected: { title: 'No rejected products', body: 'Products you reject will be listed here.' },
  blocked: { title: 'No blocked products', body: 'Products you block after approval will be listed here.' },
};

const timeAgo = (iso?: string) => {
  if (!iso) return '—';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function Products() {
  const navigate = useNavigate();

  const [status, setStatus] = useState<Status>('pending');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('newest');
  // Which column header is showing an arrow for the current dropdown choice ("newest" is the default, so no arrow)
  const headerSort = (() => {
    for (const [col, [asc, desc]] of Object.entries(HEADER_SORTS)) {
      if (sort === asc) return { key: col, dir: 'asc' as const };
      if (sort === desc && col !== 'waiting') return { key: col, dir: 'desc' as const };
    }
    return null;
  })();
  const toggleHeaderSort = (col: string) => {
    const [first, second] = HEADER_SORTS[col];
    setSort(sort === first ? second : sort === second && col !== 'waiting' ? 'newest' : first);
  };
  // Page is remembered together with the filters it belongs to: changing any
  // filter makes the stored page stale, so it reads as page 1 immediately —
  // no extra fetch with (new filter, old page) like a reset-in-effect causes.
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [decision, setDecision] = useState<{ ids: string[]; title: string; action: 'rejected' | 'blocked' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const debouncedSearch = useDebounced(search);
  const filterKey = [status, debouncedSearch, category, sort].join('|');
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (fn: (p: number) => number) => setPageState({ key: filterKey, page: fn(page) });
  const { counts, reload: reloadCounts } = useModerationCounts();

  const params = useMemo(
    () => ({
      status,
      isActive: 'all',
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
      category: category === 'all' ? undefined : category,
      sortBy: SORTS[sort].sortBy,
      sortOrder: SORTS[sort].sortOrder,
    }),
    [status, page, debouncedSearch, category, sort]
  );
  const { data, fetching, error, reload } = useProductPage(params);

  useEffect(() => {
    setSelected(new Set());
  }, [filterKey, page]);

  const products = data?.products ?? [];
  const pagination = data?.pagination;
  const firstLoad = !data && fetching;
  const refreshing = !!data && fetching;

  const refreshAll = () => {
    reload();
    reloadCounts();
  };

  const changeStatus = async (ids: string[], next: Status, why?: string) => {
    setBusy(true);
    const results = await Promise.allSettled(ids.map((id) => productAPI.updateStatus(id, next, why)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    setBusy(false);
    const ok = ids.length - failed;
    if (ok) {
      const verb = next === 'approved' ? 'approved' : next;
      toast.success(ok === 1 ? `Product ${verb}` : `${ok} products ${verb}`);
    }
    if (failed) toast.error(`${failed} product${failed > 1 ? 's' : ''} could not be updated`);
    setSelected(new Set());
    refreshAll();
  };

  const confirmDecision = async () => {
    if (!decision || !reason.trim()) return;
    await changeStatus(decision.ids, decision.action, reason.trim());
    setDecision(null);
    setReason('');
  };

  const openDecision = (ids: string[], title: string, action: 'rejected' | 'blocked') => {
    setReason('');
    setDecision({ ids, title, action });
  };

  const allOnPageSelected = products.length > 0 && products.every((p) => selected.has(p._id));
  const toggleAll = (checked: boolean) => setSelected(checked ? new Set(products.map((p) => p._id)) : new Set());
  const toggleOne = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });

  const from = pagination && pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const to = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;
  const filtersActive = !!search || category !== 'all';

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review seller listings before they go live, and take down anything that breaks the rules.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <ExportButton
            path="/products/export"
            fallbackName="products.csv"
            params={{ status, search: debouncedSearch || undefined, category: category === 'all' ? undefined : category }}
          />
          <Button variant="outline" onClick={refreshAll} disabled={fetching}>
            <RefreshCw className={`h-4 w-4 mr-2 ${fetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Status tiles double as the filter, so there's one place to look */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {STATUS_TILES.map((t) => {
          const Icon = t.icon;
          const active = status === t.key;
          const urgent = t.key === 'pending' && (counts?.pending ?? 0) > 0;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatus(t.key)}
              aria-pressed={active}
              className={`text-left rounded-xl border bg-card p-4 transition-all hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 ${t.ring} ${
                active ? `ring-2 ${t.ring} shadow-sm` : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${t.tone}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                {urgent && <span className="h-2 w-2 rounded-full bg-amber-500" aria-label="Needs attention" />}
              </div>
              <div className="mt-3 text-2xl font-semibold tabular-nums leading-none min-h-[1.5rem]">
                {counts ? counts[t.key] : <Skeleton className="h-6 w-10" />}
              </div>
              <div className="mt-1.5 text-sm font-medium">{t.label}</div>
              <div className="text-xs text-muted-foreground">{t.hint}</div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border bg-card">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, SKU or description…"
              className="pl-9 pr-9 h-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-10 md:w-[240px]">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c.category} value={c.category}>
                  {c.category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="h-10 md:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORTS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Bulk bar — replaces nothing, so the table below never jumps */}
        {status === 'pending' && selected.size > 0 && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-primary/5 border-b">
            <span className="text-sm font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={busy}
                onClick={() => changeStatus([...selected], 'approved')}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                Approve selected
              </Button>
            </div>
          </div>
        )}

        {/* List — previous rows stay put while a refetch runs; only dimmed */}
        <div className="relative">
          <div
            className={`absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-200 ${
              refreshing ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden
          >
            <div className="h-full w-1/3 bg-primary animate-[slide_1.1s_ease-in-out_infinite]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="w-10 pl-4 py-2.5">
                    {status === 'pending' && (
                      <Checkbox
                        checked={allOnPageSelected}
                        onCheckedChange={(c) => toggleAll(!!c)}
                        aria-label="Select all on this page"
                      />
                    )}
                  </th>
                  <SortHead plain label="Product" sortKey="title" sort={headerSort} onSort={toggleHeaderSort} className="py-2.5 pr-4 font-medium" />
                  <SortHead plain label="Seller" sortKey="seller" sort={headerSort} onSort={toggleHeaderSort} className="py-2.5 pr-4 font-medium" />
                  <SortHead plain label="Price" sortKey="price" sort={headerSort} onSort={toggleHeaderSort} align="right" className="py-2.5 pr-4 font-medium" />
                  <SortHead plain label={status === 'pending' ? 'Waiting' : 'Submitted'} sortKey="waiting" sort={headerSort} onSort={toggleHeaderSort} className="py-2.5 pr-4 font-medium" />
                  <th className="py-2.5 pr-4 w-52" />
                </tr>
              </thead>
              <tbody className={`transition-opacity duration-200 ${refreshing ? 'opacity-60' : 'opacity-100'}`}>
                {firstLoad &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b h-16">
                      <td colSpan={6} className="px-4">
                        <div className="flex items-center gap-4">
                          <Skeleton className="h-12 w-12 rounded-lg shrink-0" />
                          <div className="flex-1 space-y-2">
                            <Skeleton className="h-3.5 w-1/3" />
                            <Skeleton className="h-3 w-1/5" />
                          </div>
                          <Skeleton className="hidden md:block h-3.5 w-24" />
                          <Skeleton className="hidden md:block h-3.5 w-16" />
                          <Skeleton className="h-6 w-20 rounded-full" />
                        </div>
                      </td>
                    </tr>
                  ))}

                {products.map((p) => {
                  const st = p.status as Status;
                  const hasVariants = p.variants?.length > 0;
                  return (
                    <tr
                      key={p._id}
                      className="border-b last:border-b-0 h-16 hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => navigate(`/products/${p._id}`)}
                    >
                      <td className="pl-4" onClick={(e) => e.stopPropagation()}>
                        {status === 'pending' && (
                          <Checkbox
                            checked={selected.has(p._id)}
                            onCheckedChange={(c) => toggleOne(p._id, !!c)}
                            aria-label={`Select ${p.title}`}
                          />
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 shrink-0 rounded-md border bg-muted overflow-hidden">
                            {p.images?.[0] && (
                              <img
                                src={getImageUrl(p.images[0])}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium truncate max-w-[280px]">{p.title}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[280px]">
                              {p.brand?.name || 'No brand'} · {p.sku}
                            </p>
                            {(st === 'rejected' || st === 'blocked') && p.rejectionReason && (
                              <p className="text-xs text-rose-600 truncate max-w-[280px]" title={p.rejectionReason}>
                                {p.rejectionReason}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground" title={p.seller?.email}>
                        <span className="block truncate max-w-[180px]">{p.seller?.businessName || p.seller?.name || '—'}</span>
                      </td>
                      <td className="py-3 pr-4 text-right tabular-nums">
                        {hasVariants && <span className="text-xs text-muted-foreground mr-1">From</span>}₹
                        {Number(p.price || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground whitespace-nowrap" title={new Date(p.createdAt).toLocaleString()}>
                        {timeAgo(p.createdAt)}
                      </td>
                      <td className="py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          {(st === 'pending' || st === 'approved') && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => openDecision([p._id], p.title, st === 'approved' ? 'blocked' : 'rejected')}
                              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            >
                              {st === 'approved' ? 'Block' : 'Reject'}
                            </Button>
                          )}
                          {st !== 'approved' && (
                            <Button size="sm" variant={st === 'pending' ? 'default' : 'outline'} disabled={busy} onClick={() => changeStatus([p._id], 'approved')}>
                              {st === 'blocked' ? 'Unblock' : 'Approve'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!firstLoad && !error && products.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              <PackageSearch className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{filtersActive ? 'No products match your filters' : EMPTY_COPY[status].title}</p>
              <p className="text-sm text-muted-foreground mt-1">
                {filtersActive ? 'Clear the search or category to see more.' : EMPTY_COPY[status].body}
              </p>
              {filtersActive && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearch('');
                    setCategory('all');
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-16 text-center">
              <p className="font-medium">Couldn't load products</p>
              <p className="text-sm text-muted-foreground mt-1">{error}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={refreshAll}>
                Try again
              </Button>
            </div>
          )}
        </div>

        {/* Footer / pagination */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums min-h-5">
            {pagination && pagination.total > 0 ? `Showing ${from}–${to} of ${pagination.total}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination || pagination.page <= 1 || fetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </Button>
            <span className="text-muted-foreground tabular-nums px-1">
              {pagination ? `${pagination.page} / ${Math.max(1, pagination.pages)}` : '– / –'}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination || pagination.page >= pagination.pages || fetching}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={!!decision} onOpenChange={(open) => !open && setDecision(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decision?.action === 'blocked' ? 'Block' : 'Reject'} product
              {decision && decision.ids.length > 1 ? 's' : ''}
            </DialogTitle>
            <DialogDescription>
              “{decision?.title}” will be hidden from the storefront and can no longer be bought.
              {decision?.action === 'blocked' ? ' Only an admin can lift a block.' : ' The seller can fix it and resubmit.'}{' '}
              The seller will see your reason.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {QUICK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                  reason === r ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Add details the seller needs to fix this…"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecision(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={!reason.trim() || busy} onClick={confirmDecision}>
              {decision?.action === 'blocked' ? 'Block product' : 'Reject product'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
