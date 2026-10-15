import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { AlertTriangle, Hourglass, MessagesSquare, Search, Star, ThumbsDown, X } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchReviews, updateReviewStatusThunk } from '../store/slices/userSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';

type Filter = 'all' | 'pending' | 'approved' | 'rejected';
const FILTERS: Record<Filter, string> = { all: 'All reviews', pending: 'Awaiting moderation', approved: 'Approved', rejected: 'Rejected' };
const EMPTY: Record<Filter, string> = { all: 'No reviews yet.', pending: 'Nothing is waiting for moderation.', approved: 'No approved reviews yet.', rejected: 'No rejected reviews.' };
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  pending: { label: 'Awaiting moderation', dot: 'bg-amber-500', text: 'text-amber-700' },
  approved: { label: 'Approved', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejected', dot: 'bg-slate-400', text: 'text-muted-foreground' },
};
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const Stars = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${n} out of 5`}>
    {[0, 1, 2, 3, 4].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i < n ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />)}
  </span>
);

export function Reviews() {
  const dispatch = useDispatch<AppDispatch>();
  const { reviews, reviewsLoading: loading, reviewsError: error } = useSelector((state: RootState) => state.user);
  const stats = useScreenStats<{ total: number; averageRating: number; pending: number; approved: number; rejected: number }>('admin', 'reviews', reviews);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dispatch(fetchReviews());
  }, [dispatch]);

  const setStatus = async (id: string, status: 'approved' | 'rejected') => {
    try {
      await dispatch(updateReviewStatusThunk({ id, status })).unwrap();
      toast.success(`Review ${status}`);
    } catch (err: any) {
      toast.error(err || 'Failed to update review status');
    }
  };

  const term = search.trim().toLowerCase();
  const rows = reviews.filter((r: any) => (filter === 'all' || r.status === filter) && (!term || [r.user?.name, r.product?.title, r.comment].some((v) => String(v || '').toLowerCase().includes(term))));
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const Actions = ({ r }: { r: any }) => (
    <div className="flex items-center justify-end gap-2">
      {r.status !== 'rejected' && (
        <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50" onClick={() => setStatus(r._id, 'rejected')}>Reject</Button>
      )}
      {r.status !== 'approved' && (
        <Button size="sm" variant={r.status === 'pending' ? 'default' : 'outline'} onClick={() => setStatus(r._id, 'approved')}>Approve</Button>
      )}
    </div>
  );

  const columns: ListColumn<any>[] = [
    {
      key: 'review',
      label: 'Review',
      sortValue: (r) => new Date(r.createdAt).getTime(),
      firstDir: 'desc',
      className: 'w-[44%]',
      render: (r) => (
        <div className="min-w-0">
          <p className="text-sm line-clamp-2" title={r.comment}>{r.comment}</p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">{r.user?.name || 'Anonymous'} · {r.product?.title} · {day(r.createdAt)}</p>
        </div>
      ),
    },
    { key: 'rating', label: 'Rating', className: 'w-32', sortValue: (r) => r.rating, firstDir: 'desc', render: (r) => <Stars n={r.rating} /> },
    { key: 'status', label: 'Status', className: 'w-48', sortValue: (r) => ['pending', 'approved', 'rejected'].indexOf(r.status), render: (r) => <DotLabel {...(STATUS[r.status] || { label: r.status, dot: 'bg-slate-400' })} /> },
    { key: 'actions', label: '', className: 'w-44', render: (r) => <Actions r={r} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reviews</h1>
        <p className="text-sm text-muted-foreground mt-1">Moderate customer feedback. Only approved reviews appear on products.</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <StatTiles
        tiles={[
          { label: 'All reviews', value: stats?.total, hint: stats ? `${stats.approved} approved` : undefined, icon: MessagesSquare, tone: 'neutral', ...tile('all') },
          { label: 'Average rating', value: stats ? (stats.total ? `${stats.averageRating.toFixed(1)} ★` : '–') : undefined, hint: 'Approved reviews only', icon: Star, tone: 'info' },
          { label: 'Awaiting moderation', value: stats?.pending, hint: 'Not shown until approved', icon: Hourglass, tone: (stats?.pending ?? 0) > 0 ? 'warning' : 'neutral', ...tile('pending') },
          { label: 'Rejected', value: stats?.rejected, hint: 'Hidden from products', icon: ThumbsDown, tone: 'neutral', ...tile('rejected') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by customer, product or comment…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(FILTERS) as Filter[]).map((k) => <SelectItem key={k} value={k}>{FILTERS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(r) => r._id}
          loading={loading}
          mobileCard={(r) => (
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-3"><Stars n={r.rating} /><DotLabel {...(STATUS[r.status] || { label: r.status, dot: 'bg-slate-400' })} className="text-xs" /></div>
              <p className="text-sm line-clamp-3">{r.comment}</p>
              <p className="text-xs text-muted-foreground truncate">{r.user?.name || 'Anonymous'} · {r.product?.title}</p>
              <Actions r={r} />
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <MessagesSquare className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No reviews match your search' : EMPTY[filter]}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all reviews</Button>}
            </div>
          }
        />
      </div>
    </div>
  );
}
