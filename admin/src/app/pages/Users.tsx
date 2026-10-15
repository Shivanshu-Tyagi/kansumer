import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchUsers, updateUserStatusThunk } from '../store/slices/userSlice';
import { Search, X, Users as UsersIcon, UserCheck, UserX, UserPlus } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';

type Filter = 'all' | 'active' | 'blocked' | 'new';
const FILTERS: Record<Filter, string> = { all: 'All users', active: 'Active', blocked: 'Blocked', new: 'New this month' };
const THIRTY_DAYS = 30 * 24 * 3600 * 1000;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function Users() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { users, loading } = useSelector((state: RootState) => state.user);
  const stats = useScreenStats<{ total: number; active: number; blocked: number; newLast30Days: number; unverified: number }>('admin', 'users', users);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dispatch(fetchUsers());
  }, [dispatch]);

  const toggleBlock = (id: string, name: string, isActive: boolean) => {
    // Blocking locks the customer out immediately — worth one confirmation
    if (isActive && !window.confirm(`Block ${name}? They won't be able to sign in or order until you unblock them.`)) return;
    dispatch(updateUserStatusThunk({ id, status: isActive ? 'blocked' : 'active' }));
  };

  const term = search.trim().toLowerCase();
  const now = Date.now();
  const rows = users.filter((u: any) => {
    const matches = filter === 'all' || (filter === 'active' && u.isActive) || (filter === 'blocked' && !u.isActive) || (filter === 'new' && now - new Date(u.createdAt).getTime() < THIRTY_DAYS);
    return matches && (!term || [u.name, u.email].some((v) => String(v || '').toLowerCase().includes(term)));
  });
  const tile = (key: Filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<any>[] = [
    {
      key: 'user',
      label: 'User',
      sortValue: (u) => String(u.name || '').toLowerCase(),
      render: (u) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[260px]">{u.name}</p>
          <p className="text-xs text-muted-foreground truncate max-w-[260px]">{u.email}</p>
        </div>
      ),
    },
    { key: 'joined', label: 'Joined', className: 'w-40', sortValue: (u) => new Date(u.createdAt).getTime(), firstDir: 'desc', render: (u) => <span className="text-muted-foreground whitespace-nowrap">{day(u.createdAt)}</span> },
    {
      key: 'status',
      label: 'Status',
      className: 'w-36',
      sortValue: (u) => (u.isActive ? 1 : 0),
      render: (u) => (u.isActive ? <DotLabel label="Active" dot="bg-emerald-500" /> : <DotLabel label="Blocked" dot="bg-rose-500" text="text-rose-700" />),
    },
    {
      key: 'actions',
      label: '',
      className: 'w-32',
      align: 'right',
      render: (u) => (
        <Button
          size="sm"
          variant={u.isActive ? 'ghost' : 'outline'}
          className={u.isActive ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50' : ''}
          onClick={(e) => { e.stopPropagation(); toggleBlock(u._id, u.name, u.isActive); }}
        >
          {u.isActive ? 'Block' : 'Unblock'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground mt-1">Customer accounts. Open one to see their orders and activity.</p>
      </div>

      <StatTiles
        tiles={[
          { label: 'All users', value: stats?.total, hint: stats ? `${stats.unverified} email not verified` : undefined, icon: UsersIcon, tone: 'neutral', ...tile('all') },
          { label: 'Active', value: stats?.active, hint: 'Can sign in and order', icon: UserCheck, tone: 'success', ...tile('active') },
          { label: 'Blocked', value: stats?.blocked, hint: 'Access switched off', icon: UserX, tone: (stats?.blocked ?? 0) > 0 ? 'danger' : 'neutral', ...tile('blocked') },
          { label: 'New this month', value: stats?.newLast30Days, hint: 'Joined in the last 30 days', icon: UserPlus, tone: 'info', ...tile('new') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name or email…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(FILTERS) as Filter[]).map((k) => <SelectItem key={k} value={k}>{FILTERS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(u) => u._id}
          loading={loading}
          onRowClick={(u) => navigate(`/users/${u._id}`)}
          mobileCard={(u) => (
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate">{u.name}</p>
                <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                <div className="mt-1">{u.isActive ? <DotLabel label="Active" dot="bg-emerald-500" className="text-xs" /> : <DotLabel label="Blocked" dot="bg-rose-500" text="text-rose-700" className="text-xs" />}</div>
              </div>
              <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); toggleBlock(u._id, u.name, u.isActive); }}>{u.isActive ? 'Block' : 'Unblock'}</Button>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <UsersIcon className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No users match your search' : 'No users here'}</p>
              <p className="text-sm text-muted-foreground mt-1">{term ? 'Try a different name or email.' : 'Nobody matches this filter.'}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all users</Button>}
            </div>
          }
        />
      </div>
    </div>
  );
}
