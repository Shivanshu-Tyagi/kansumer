import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { AlertCircle, ArrowRight, CheckCircle2, IndianRupee, RefreshCw, ShoppingCart, Store, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RootState, AppDispatch } from '../store';
import { fetchDashboardStats, fetchRevenueTrend } from '../store/slices/dashboardSlice';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { StatTiles } from '../components/StatTiles';
import { useScreenStats } from '../hooks/useScreenStats';

interface Attention {
  productsPending: number;
  sellersPending: number;
  sellersFlagged: number;
  brandsAwaitingReview: number;
  returnsAwaitingRefund: number;
  returnsOverdue: number;
  complaintsOverdue: number;
  complaintsEscalated: number;
  ticketsOpen: number;
  ticketsOverdue: number;
  ordersToDispatch: number;
  ordersNeedingAttention: number;
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export function Dashboard() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { stats, revenueData, loading, error } = useSelector((state: RootState) => state.dashboard);
  const attention = useScreenStats<Attention>('admin', 'attention', stats);

  const loadDashboard = () => {
    dispatch(fetchDashboardStats());
    dispatch(fetchRevenueTrend());
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  // Skeleton only until the first numbers arrive; a refresh keeps the page as it is
  if (loading && stats.totalUsers === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-2"><Skeleton className="h-7 w-40" /><Skeleton className="h-4 w-72" /></div>
        <Skeleton className="h-40 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-xl" />)}</div>
        <Skeleton className="h-[320px] rounded-xl" />
      </div>
    );
  }

  // Everything an admin can act on, in the order that usually matters. Zero rows are hidden.
  const todo = attention
    ? [
        { n: attention.productsPending, label: 'products awaiting review', to: '/products' },
        { n: attention.sellersPending, label: 'seller applications to approve', to: '/sellers' },
        { n: attention.brandsAwaitingReview, label: 'brands awaiting verification', to: '/brands' },
        { n: attention.returnsAwaitingRefund, label: 'returns waiting for your refund decision', to: '/returns' },
        { n: attention.returnsOverdue, label: 'returns where the seller missed the window', to: '/returns', urgent: true },
        { n: attention.complaintsEscalated, label: 'escalated complaints', to: '/complaints', urgent: true },
        { n: attention.complaintsOverdue, label: 'complaints the seller hasn’t answered in time', to: '/complaints', urgent: true },
        { n: attention.ticketsOverdue, label: 'seller tickets still waiting for a first reply', to: '/tickets', urgent: true },
        { n: attention.ticketsOpen - attention.ticketsOverdue, label: 'seller tickets waiting for your reply', to: '/tickets' },
        { n: attention.ordersNeedingAttention, label: 'orders with a failed delivery or return to sender', to: '/orders', urgent: true },
        { n: attention.sellersFlagged, label: 'sellers flagged for repeated late dispatch', to: '/sellers', urgent: true },
      ].filter((r) => r.n > 0)
    : [];

  const quiet = revenueData.every((d: any) => !d.revenue);
  const avgSale = (stats.deliveredSubOrders ?? 0) > 0 ? stats.totalRevenue / (stats.deliveredSubOrders as number) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">What needs you today, and how the marketplace is doing.</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error} — figures below may be stale.
        </div>
      )}

      <section className="rounded-xl border bg-card">
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3">
          <h2 className="font-semibold">Needs your attention</h2>
          {attention && <span className="text-sm text-muted-foreground tabular-nums">{todo.length ? `${todo.length} item${todo.length === 1 ? '' : 's'}` : ''}</span>}
        </div>
        {!attention ? (
          <div className="p-5 space-y-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>
        ) : todo.length === 0 ? (
          <div className="flex items-center gap-3 px-5 py-6 text-sm text-muted-foreground">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            You're all caught up. Nothing is waiting on you.
          </div>
        ) : (
          <ul className="divide-y">
            {todo.map((r) => (
              <li key={r.label}>
                <button type="button" onClick={() => navigate(r.to)} className="w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-muted/40 transition-colors">
                  <span className={`min-w-[2rem] text-center rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums ${r.urgent ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{r.n}</span>
                  <span className="flex-1 text-sm">{r.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StatTiles
        tiles={[
          { label: 'Delivered sales', value: inr(stats.totalRevenue), hint: avgSale ? `${inr(avgSale)} average per sale` : 'Delivered orders only', icon: IndianRupee, tone: 'success', onClick: () => navigate('/reports') },
          { label: 'Orders', value: stats.totalOrders.toLocaleString('en-IN'), hint: stats.pendingOrders ? `${stats.pendingOrders} awaiting dispatch` : 'All time', icon: ShoppingCart, tone: 'info', onClick: () => navigate('/orders') },
          { label: 'Sellers', value: stats.totalSellers.toLocaleString('en-IN'), hint: attention?.sellersPending ? `${attention.sellersPending} pending approval` : 'Active on the marketplace', icon: Store, tone: 'neutral', onClick: () => navigate('/sellers') },
          { label: 'Customers', value: stats.totalUsers.toLocaleString('en-IN'), hint: 'Registered accounts', icon: Users, tone: 'neutral', onClick: () => navigate('/users') },
        ]}
      />

      <section className="rounded-xl border bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Revenue, last 7 days</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{quiet ? 'No sales in this period yet.' : 'Order value placed each day, excluding cancelled orders.'}</p>
          </div>
        </div>
        <div className="mt-4 h-[240px]">
          {quiet ? (
            <div className="h-full rounded-lg border border-dashed flex items-center justify-center text-sm text-muted-foreground">Sales will chart here as orders come in.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 5, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(v) => { const d = new Date(v); return `${d.getDate()}/${d.getMonth() + 1}`; }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                <Tooltip formatter={(v: number) => [inr(v), 'Revenue']} labelFormatter={(l) => new Date(l).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} />
                <Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2} fill="url(#adminRevenue)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}
