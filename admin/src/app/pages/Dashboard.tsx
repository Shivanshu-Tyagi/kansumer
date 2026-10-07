import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchDashboardStats, fetchRevenueTrend } from '../store/slices/dashboardSlice';
import {
  Users,
  Store,
  IndianRupee,
  ShoppingCart,
  Activity,
  AlertCircle,
  RefreshCw,
  Package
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
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';

export function Dashboard() {
  const dispatch = useDispatch<AppDispatch>();
  const { stats, revenueData, loading, error } = useSelector((state: RootState) => state.dashboard);

  const loadDashboard = () => {
    dispatch(fetchDashboardStats());
    dispatch(fetchRevenueTrend());
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const statCards = [
    {
      title: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      icon: Users,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      title: 'Total Sellers',
      value: stats.totalSellers.toLocaleString(),
      icon: Store,
      color: 'text-green-600',
      bg: 'bg-green-50',
    },
    {
      title: 'Total Revenue',
      value: `₹${(stats.totalRevenue / 1000).toFixed(1)}K`,
      icon: IndianRupee,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    {
      title: 'Total Orders',
      value: stats.totalOrders.toLocaleString(),
      icon: ShoppingCart,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
    },
  ];

  if (loading && stats.totalUsers === 0) {
    return (
      <div className="h-[80vh] flex flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-500 font-medium animate-pulse">Syncing system metrics...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">Monitor platform growth and activity.</p>
        </div>
        <button
          onClick={loadDashboard}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 bg-white text-gray-600 rounded-full text-xs font-medium border border-gray-200 hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error} — figures below may be stale.
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className="border-gray-200 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className={`h-10 w-10 ${card.bg} ${card.color} rounded-lg flex items-center justify-center mb-4`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-gray-500">{card.title}</p>
                  <p className="text-2xl font-bold text-gray-900 tracking-tight">{card.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Analytics Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-gray-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-7">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600" />
              Revenue Growth
            </CardTitle>
            <p className="text-xs text-gray-400">Last 7 Days</p>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData}>
                  <defs>
                    <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    tickFormatter={(value) => {
                      const date = new Date(value);
                      return `${date.getMonth() + 1}/${date.getDate()}`;
                    }}
                    dy={10}
                  />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                    }}
                    formatter={(value: number) => [`₹${value.toLocaleString()}`, 'Revenue']}
                    labelFormatter={(label) => new Date(label).toLocaleDateString()}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorVal)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Package className="h-4 w-4 text-blue-600" />
              Logistics Overview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {[
              { label: 'Pending Logistics', value: stats.pendingOrders, color: 'bg-amber-500', max: stats.totalOrders },
              { label: 'Execution Complete', value: stats.completedOrders, color: 'bg-green-500', max: stats.totalOrders },
              { label: 'Global User Base', value: stats.totalUsers ?? 0, color: 'bg-blue-600', max: stats.totalUsers + 100 }
            ].map(item => (
              <div key={item.label} className="space-y-2">
                <div className="flex justify-between items-end">
                  <p className="text-xs font-medium text-gray-500">{item.label}</p>
                  <p className="text-sm font-bold text-gray-900">{item.value.toLocaleString()}</p>
                </div>
                <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className={`h-full ${item.color} rounded-full transition-all duration-500`} 
                    style={{ width: `${Math.min((item.value / (item.max || 1)) * 100, 100)}%` }} 
                  />
                </div>
              </div>
            ))}
            
            <div className="pt-6 mt-6 border-t border-gray-100">
              <p className="text-xs text-gray-500 font-medium mb-1">Avg Yield per Transaction</p>
              <p className="text-2xl font-bold text-gray-900 tracking-tight">
                ₹{stats.totalOrders > 0 ? (stats.totalRevenue / stats.totalOrders).toFixed(2) : '0.00'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Alerts */}
      {stats.pendingOrders > 0 && (
        <Card className="border-amber-100 bg-amber-50/50">
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  {stats.pendingOrders} order{stats.pendingOrders === 1 ? '' : 's'} awaiting seller dispatch
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Check the Orders page if this number looks stuck.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
