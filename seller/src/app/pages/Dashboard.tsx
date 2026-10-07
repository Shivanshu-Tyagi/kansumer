import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchDashboardStats, fetchRevenueData } from '../store/slices/dashboardSlice';
import { fetchPerformance } from '../store/slices/performanceSlice';
import { StatsCard } from '../components/StatsCard';
import { NextActions } from '../components/NextActions';
import { OnboardingProgressCard } from '../components/onboarding/OnboardingProgressBar';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  DollarSign,
  ShoppingCart,
  Package,
  AlertCircle,
  TrendingUp,
  Truck,
  RotateCcw,
  Ban,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export function Dashboard() {
  const dispatch = useDispatch<AppDispatch>();
  const { stats, revenueData, loading, error } = useSelector(
    (state: RootState) => state.dashboard
  );
  const { progress: onboardingProgress, profile: onboardingProfile } = useSelector(
    (state: RootState) => state.onboarding
  );
  const { data: performance } = useSelector((state: RootState) => state.performance);

  React.useEffect(() => {
    dispatch(fetchDashboardStats());
    dispatch(fetchRevenueData());
    dispatch(fetchPerformance());
  }, [dispatch]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-foreground"></div>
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
        <button
          onClick={() => dispatch(fetchDashboardStats())}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-[var(--foreground)]/90 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1 text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Here's what's happening with your store.</p>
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

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatsCard
          title="Total Revenue"
          value={`₹${stats.totalRevenue.toLocaleString()}`}
          icon={DollarSign}
          trend={{ value: stats.revenueGrowth, isPositive: true }}
        />
        <StatsCard
          title="Total Orders"
          value={stats.totalOrders}
          icon={ShoppingCart}
          trend={{ value: stats.ordersGrowth, isPositive: stats.ordersGrowth >= 0 }}
        />
        <StatsCard
          title="Total Products"
          value={stats.totalProducts}
          icon={Package}
        />
        <StatsCard
          title="Pending Orders"
          value={stats.pendingOrders}
          icon={AlertCircle}
        />
      </div>

      {/* Revenue Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Revenue Trend (Last 15 Days)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={revenueData}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return `${date.getMonth() + 1}/${date.getDate()}`;
                }}
              />
              <YAxis />
              <Tooltip
                formatter={(value: number) => [`₹${value.toLocaleString()}`, 'Revenue']}
                labelFormatter={(label) => {
                  const date = new Date(label);
                  return date.toLocaleDateString();
                }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="var(--accent)"
                fillOpacity={1}
                fill="url(#colorRevenue)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Orders Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Orders Trend</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={revenueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return `${date.getMonth() + 1}/${date.getDate()}`;
                }}
              />
              <YAxis />
              <Tooltip
                formatter={(value: number) => [value, 'Orders']}
                labelFormatter={(label) => {
                  const date = new Date(label);
                  return date.toLocaleDateString();
                }}
              />
              <Line
                type="monotone"
                dataKey="orders"
                stroke="var(--foreground)"
                strokeWidth={2}
                dot={{ fill: 'var(--foreground)' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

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
