import React from 'react';
import { useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchDashboardStats, fetchRevenueData } from '../store/slices/dashboardSlice';
import { fetchPerformance } from '../store/slices/performanceSlice';
import { NextActions } from '../components/NextActions';
import { StatTiles } from '../components/StatTiles';
import { Skeleton } from '../components/ui/skeleton';
import { OnboardingProgressCard } from '../components/onboarding/OnboardingProgressBar';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { AlertCircle, Boxes, Clock, IndianRupee, ShoppingCart, TrendingUp, Truck, RotateCcw, Ban, MessageSquare, ShieldAlert } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** One chart for the last 15 days with a Revenue / Orders switch (was two stacked 300px charts). */
function TrendCard({ data }: { data: { date: string; revenue: number; orders: number }[] }) {
  const [metric, setMetric] = React.useState<'revenue' | 'orders'>('revenue');
  const total = data.reduce((n, d) => n + (metric === 'revenue' ? d.revenue : d.orders), 0);
  const quiet = data.every((d) => !d.revenue && !d.orders);
  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Last 15 days</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {quiet ? 'No sales yet in this period.' : metric === 'revenue' ? `${inr(total)} earned` : `${total} order${total === 1 ? '' : 's'}`}
          </p>
        </div>
        <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Chart metric">
          {(['revenue', 'orders'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={metric === m}
              type="button"
              onClick={() => setMetric(m)}
              className={`px-3 py-1 rounded-md capitalize transition-colors ${metric === m ? 'bg-secondary font-medium' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 h-[220px]">
        {quiet ? (
          <div className="h-full rounded-lg border border-dashed flex items-center justify-center text-sm text-muted-foreground">
            Sales and orders will chart here as they come in.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} tickFormatter={(v) => { const d = new Date(v); return `${d.getDate()}/${d.getMonth() + 1}`; }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12 }} allowDecimals={false} tickFormatter={(v) => (metric === 'revenue' && v >= 1000 ? `${v / 1000}k` : v)} />
              <Tooltip
                formatter={(v: number) => [metric === 'revenue' ? inr(v) : v, metric === 'revenue' ? 'Earned' : 'Orders']}
                labelFormatter={(l) => new Date(l).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              />
              <Area type="monotone" dataKey={metric} stroke="var(--accent)" strokeWidth={2} fill="url(#trendFill)" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

export function Dashboard() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { stats, revenueData, loading, error } = useSelector((state: RootState) => state.dashboard);
  const { progress: onboardingProgress, profile: onboardingProfile } = useSelector((state: RootState) => state.onboarding);
  const { data: performance } = useSelector((state: RootState) => state.performance);

  React.useEffect(() => {
    dispatch(fetchDashboardStats());
    dispatch(fetchRevenueData());
    dispatch(fetchPerformance());
  }, [dispatch]);

  // Skeleton only until the first numbers arrive. A later refetch keeps the page
  // as it is (this used to swap the whole dashboard for a spinner every time).
  if (!stats && !error) {
    return (
      <div className="space-y-6">
        <div className="space-y-2"><Skeleton className="h-7 w-40" /><Skeleton className="h-4 w-64" /></div>
        <Skeleton className="h-10 w-2/3 rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-xl" />)}</div>
        <Skeleton className="h-[320px] rounded-xl" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
        <AlertCircle className="h-10 w-10 text-[var(--destructive)]/60" />
        <div>
          <p className="font-medium text-foreground">Couldn't load your dashboard</p>
          <p className="text-sm text-muted-foreground mt-1">{error || 'Something went wrong. Please try again.'}</p>
        </div>
        <button onClick={() => dispatch(fetchDashboardStats())} className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-[var(--foreground)]/90 transition-colors">
          Retry
        </button>
      </div>
    );
  }

  const growth = stats.ordersGrowth;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1 text-foreground">Dashboard</h1>
        <p className="text-muted-foreground text-sm">What needs you today, and how the store is doing.</p>
      </div>

      {/* Next actions — what needs attention right now, not just numbers */}
      <NextActions
        dispatchOverdueCount={stats.dispatchOverdueCount}
        pendingOrders={stats.pendingOrders}
        lowStockProducts={stats.lowStockProducts}
        openComplaintsCount={stats.openComplaintsCount}
        pendingReturnsCount={stats.pendingReturnsCount}
      />

      {/* Onboarding progress (hidden once verified) */}
      {onboardingProfile && onboardingProfile.onboarding?.status !== 'approved' && (
        <OnboardingProgressCard progress={onboardingProgress} onboarding={onboardingProfile.onboarding} />
      )}

      <StatTiles
        tiles={[
          { label: 'Net earnings', value: inr(stats.totalRevenue), hint: 'Excludes cancelled & returned', icon: IndianRupee, tone: 'success', onClick: () => navigate('/settlement') },
          { label: 'Orders', value: stats.totalOrders, hint: growth ? `${growth > 0 ? '+' : ''}${growth}% vs previous 30 days` : 'All time', icon: ShoppingCart, tone: 'info', onClick: () => navigate('/orders') },
          { label: 'Products', value: stats.totalProducts, hint: 'In your catalogue', icon: Boxes, tone: 'neutral', onClick: () => navigate('/products') },
          { label: 'To accept', value: stats.pendingOrders, hint: 'New orders waiting on you', icon: Clock, tone: stats.pendingOrders > 0 ? 'warning' : 'neutral', onClick: () => navigate('/orders') },
        ]}
      />

      <TrendCard data={revenueData} />

      {/* Seller Performance */}
      {performance && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Seller Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            {performance.flaggedForReview && (
              <div className="mb-4 flex items-center gap-3 rounded-md border border-[var(--destructive)]/25 bg-[var(--destructive)]/5 p-4">
                <ShieldAlert className="h-5 w-5 text-[var(--destructive)] shrink-0" />
                <p className="text-sm text-[var(--destructive)]">
                  Your account has been flagged for review due to repeated dispatch delays. Please ship
                  orders on time to avoid further action.
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="flex items-center gap-3 rounded-md border border-border p-4">
                <div className="p-2 rounded-md bg-secondary"><Truck className="h-5 w-5 text-foreground" /></div>
                <div>
                  <p className="text-xs text-muted-foreground">Dispatch On-Time</p>
                  <p className="text-lg font-semibold font-mono text-foreground">
                    {performance.dispatchSlaCompliance === null ? '—' : `${performance.dispatchSlaCompliance}%`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-md border border-border p-4">
                <div className="p-2 rounded-md bg-secondary"><Ban className="h-5 w-5 text-foreground" /></div>
                <div>
                  <p className="text-xs text-muted-foreground">Cancellation Rate</p>
                  <p className="text-lg font-semibold font-mono text-foreground">
                    {performance.cancellationRate === null ? '—' : `${performance.cancellationRate}%`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-md border border-border p-4">
                <div className="p-2 rounded-md bg-secondary"><RotateCcw className="h-5 w-5 text-foreground" /></div>
                <div>
                  <p className="text-xs text-muted-foreground">Return Rate</p>
                  <p className="text-lg font-semibold font-mono text-foreground">
                    {performance.returnRate === null ? '—' : `${performance.returnRate}%`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-md border border-border p-4">
                <div className="p-2 rounded-md bg-secondary"><MessageSquare className="h-5 w-5 text-foreground" /></div>
                <div>
                  <p className="text-xs text-muted-foreground">Complaint Rate</p>
                  <p className="text-lg font-semibold font-mono text-foreground">
                    {performance.complaintRate === null ? '—' : `${performance.complaintRate}%`}
                  </p>
                </div>
              </div>
            </div>
            {performance.dispatchViolationCount > 0 && (
              <p className="text-xs text-muted-foreground mt-4">
                {performance.dispatchViolationCount} late dispatch{performance.dispatchViolationCount === 1 ? '' : 'es'} recorded
                {performance.lastSlaViolationAt ? ` · most recent ${new Date(performance.lastSlaViolationAt).toLocaleDateString()}` : ''}
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
