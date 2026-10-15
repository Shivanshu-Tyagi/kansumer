import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { Search, ShieldAlert, UserCheck, UserPlus, Users, X, Star } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchSellers, updateSellerStatusThunk } from '../store/slices/sellerSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';

type Filter = 'all' | 'pending' | 'approved' | 'blocked' | 'flagged';
const FILTERS: Record<Filter, { label: string; match: (s: any) => boolean }> = {
  all: { label: 'All sellers', match: () => true },
  pending: { label: 'Pending approval', match: (s) => s.sellerStatus === 'pending' },
  approved: { label: 'Approved', match: (s) => s.sellerStatus === 'approved' },
  blocked: { label: 'Blocked', match: (s) => s.sellerStatus === 'blocked' },
  flagged: { label: 'Flagged for review', match: (s) => !!s.slaRecord?.flaggedForReview },
};
const EMPTY: Record<Filter, string> = {
  all: 'No sellers yet.', pending: 'No applications are waiting.', approved: 'No approved sellers yet.', blocked: 'No blocked sellers.', flagged: 'No sellers are flagged.',
};
const STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  pending: { label: 'Pending', dot: 'bg-amber-500', text: 'text-amber-700' },
  approved: { label: 'Approved', dot: 'bg-emerald-500' },
  blocked: { label: 'Blocked', dot: 'bg-rose-500', text: 'text-rose-700' },
};
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function Sellers() {
  const dispatch = useDispatch<AppDispatch>();
  const { sellers, loading } = useSelector((state: RootState) => state.seller);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dispatch(fetchSellers());
  }, [dispatch]);

  const count = (f: Filter) => sellers.filter(FILTERS[f].match).length;
  const loaded = sellers.length > 0 || !loading;

  const setStatus = async (id: string, status: 'approved' | 'blocked', done: string) => {
    try {
      await dispatch(updateSellerStatusThunk({ id, status })).unwrap();
      toast.success(done);
    } catch (error: any) {
      toast.error(error || 'Could not update the seller');
    }
  };
  const block = (s: any) => {
    // Blocking takes the seller (and their listings) off the marketplace — confirm first
    if (!window.confirm(`Block ${s.businessName || s.name}? They won't be able to sell until you unblock them.`)) return;
    setStatus(s._id, 'blocked', 'Seller blocked');
  };

  const term = search.trim().toLowerCase();
  const rows = sellers.filter(
    (s: any) => FILTERS[filter].match(s) && (!term || [s.name, s.businessName, s.email].some((v) => String(v || '').toLowerCase().includes(term)))
  );
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const Actions = ({ s }: { s: any }) => (
    <div className="flex items-center justify-end gap-2">
      {s.sellerStatus !== 'blocked' && (
        <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50" onClick={(e) => { e.stopPropagation(); block(s); }}>Block</Button>
      )}
      {s.sellerStatus === 'pending' && (
        <Button size="sm" onClick={(e) => { e.stopPropagation(); setStatus(s._id, 'approved', 'Seller approved'); }}>Approve</Button>
      )}
      {s.sellerStatus === 'blocked' && (
        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setStatus(s._id, 'approved', 'Seller unblocked'); }}>Unblock</Button>
      )}
    </div>
  );

  const columns: ListColumn<any>[] = [
    {
      key: 'seller',
      label: 'Seller',
      sortValue: (s) => String(s.businessName || s.name || '').toLowerCase(),
      render: (s) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[240px] flex items-center gap-1.5">
            {s.businessName || s.name}
            {s.slaRecord?.flaggedForReview && (
              <span title={`${s.slaRecord.dispatchViolationCount} dispatch SLA violations`}><ShieldAlert className="h-3.5 w-3.5 text-rose-500" /></span>
            )}
          </p>
          <p className="text-xs text-muted-foreground truncate max-w-[240px]">{s.email}</p>
        </div>
      ),
    },
    {
      key: 'onboarding',
      label: 'Onboarding',
      className: 'w-48',
      sortValue: (s) => s.onboarding?.completionPercent || 0,
      firstDir: 'desc',
      render: (s) => {
        const pct = Math.min(100, s.onboarding?.completionPercent || 0);
        return (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary">
              <div className={`h-full rounded-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
          </div>
        );
      },
    },
    { key: 'joined', label: 'Joined', className: 'w-36', sortValue: (s) => new Date(s.createdAt).getTime(), firstDir: 'desc', render: (s) => <span className="text-muted-foreground whitespace-nowrap">{day(s.createdAt)}</span> },
    {
      key: 'rating',
      label: 'Rating',
      align: 'right',
      className: 'w-24',
      sortValue: (s) => s.rating || 0,
      firstDir: 'desc',
      render: (s) => (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          {Number(s.rating || 0).toFixed(1)}
        </span>
      ),
    },
    { key: 'status', label: 'Status', className: 'w-36', sortValue: (s) => ['pending', 'approved', 'blocked'].indexOf(s.sellerStatus), render: (s) => <DotLabel {...(STATUS[s.sellerStatus] || { label: s.sellerStatus, dot: 'bg-slate-400' })} /> },
    { key: 'actions', label: '', className: 'w-44', render: (s) => <Actions s={s} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sellers</h1>
        <p className="text-sm text-muted-foreground mt-1">Review applications and manage seller accounts.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'All sellers', value: loaded ? sellers.length : undefined, hint: 'Every account', icon: Users, tone: 'neutral', ...tile('all') },
          { label: 'Approved', value: loaded ? count('approved') : undefined, hint: 'Can sell', icon: UserCheck, tone: 'success', ...tile('approved') },
          { label: 'Pending approval', value: loaded ? count('pending') : undefined, hint: 'Waiting on you', icon: UserPlus, tone: count('pending') > 0 ? 'warning' : 'neutral', ...tile('pending') },
          { label: 'Flagged', value: loaded ? count('flagged') : undefined, hint: 'Repeated late dispatch', icon: ShieldAlert, tone: count('flagged') > 0 ? 'danger' : 'neutral', ...tile('flagged') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, business or email…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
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
          rowKey={(s) => s._id}
          loading={loading}
          mobileCard={(s) => (
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{s.businessName || s.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.email}</p>
                </div>
                <DotLabel {...(STATUS[s.sellerStatus] || { label: s.sellerStatus, dot: 'bg-slate-400' })} className="text-xs" />
              </div>
              <Actions s={s} />
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <Users className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No sellers match your search' : EMPTY[filter]}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all sellers</Button>}
            </div>
          }
        />
      </div>
    </div>
  );
}
