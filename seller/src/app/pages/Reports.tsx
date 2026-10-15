import { useScreenStats } from '../hooks/useScreenStats';
import { downloadCsv } from '../utils/downloadCsv';
import React, { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProducts } from '../store/slices/productsSlice';
import { fetchOrders, SellerOrder as Order } from '../store/slices/ordersSlice';
import { fetchRevenueData } from '../store/slices/dashboardSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { Download, FileText, IndianRupee, ShoppingCart, Package, TrendingUp } from 'lucide-react';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const NON_REVENUE_STATUSES = new Set(['cancelled', 'returned']);

const formatINR = (value: number) => `₹${Math.round(value || 0).toLocaleString('en-IN')}`;

const itemProductId = (item: any): string =>
  typeof item?.productId === 'object' && item.productId !== null ? String(item.productId._id) : String(item?.productId ?? '');

const customerName = (order: Order): string => {
  const user = order.userId as any;
  return (user && typeof user === 'object' && user.name) || order.shippingAddress?.name || 'Guest Customer';
};

interface TransactionRow {
  orderNumber: string;
  customer: string;
  units: number;
  amount: number;
  status: string;
  date: string;
  createdAt: string;
}

export function Reports() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: products, loading: productsLoading } = useSelector((state: RootState) => state.products);
  const { items: orders, loading: ordersLoading } = useSelector((state: RootState) => state.orders);
  const { revenueData } = useSelector((state: RootState) => state.dashboard);

  useEffect(() => {
    dispatch(fetchProducts({ limit: 100 }));
    dispatch(fetchOrders());
    dispatch(fetchRevenueData());
  }, [dispatch]);

  const loading = (productsLoading || ordersLoading) && orders.length === 0 && products.length === 0;

  // Only this seller's line items count towards revenue / units
  const sellerProductIds = useMemo(() => new Set(products.map((p) => String(p._id))), [products]);

  const sellerShare = (order: Order) => {
    const mine = (order.items || []).filter(
      (item) => sellerProductIds.size === 0 || sellerProductIds.has(itemProductId(item)),
    );
    const amount = mine.length
      ? mine.reduce((sum, item) => sum + (Number(item.total) || Number(item.price) * Number(item.quantity) || 0), 0)
      : Number(order.finalAmount) || 0;
    const units = mine.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    return { amount, units };
  };

  const transactions: TransactionRow[] = useMemo(
    () =>
      [...orders]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((order) => {
          const { amount, units } = sellerShare(order);
          return {
            orderNumber: order.orderNumber || order._id,
            customer: customerName(order),
            units,
            amount,
            status: order.orderStatus || 'pending',
            date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '-',
            createdAt: order.createdAt,
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, sellerProductIds],
  );

  const summary = useMemo(() => {
    const revenueRows = transactions.filter((t) => !NON_REVENUE_STATUSES.has(t.status.toLowerCase()));
    const totalRevenue = revenueRows.reduce((s, t) => s + t.amount, 0);
    const unitsSold = revenueRows.reduce((s, t) => s + t.units, 0);
    return {
      totalRevenue,
      totalOrders: transactions.length,
      unitsSold,
      avgOrderValue: revenueRows.length ? totalRevenue / revenueRows.length : 0,
    };
  }, [transactions]);

  // Products by category
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => map.set(p.category || 'Uncategorised', (map.get(p.category || 'Uncategorised') || 0) + 1));
    return Array.from(map, ([category, count]) => ({ category, products: count })).sort((a, b) => b.products - a.products);
  }, [products]);

  // Orders by status
  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((t) => {
      const label = t.status.charAt(0).toUpperCase() + t.status.slice(1).toLowerCase();
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map, ([status, count]) => ({ status, count }));
  }, [transactions]);

  const transactionColumns = [
    { key: 'orderNumber', label: 'Order Number' },
    { key: 'customer', label: 'Customer' },
    { key: 'units', label: 'Units' },
    {
      key: 'amount',
      label: 'Amount',
      render: (amount: number) => formatINR(amount),
    },
    {
      key: 'status',
      label: 'Status',
      render: (status: string) => <StatusBadge status={status} />,
    },
    { key: 'date', label: 'Date' },
  ];

  // Full export from the server (every order, one row per item) — the table below
  // only holds the most recent page, so exporting that would silently omit older orders.
  const [exporting, setExporting] = React.useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadCsv('/seller-orders/export', {}, 'orders.csv');
      toast.success('Report exported');
    } catch {
      toast.error('Export failed — please try again');
    } finally {
      setExporting(false);
    }
  };

  // Totals come from the server across ALL of the seller's orders — the list
  // loaded here is only the most recent page, so summing it under-counts.
  const sales = useScreenStats<{ grossSales: number; unitsSold: number; totalOrders: number; avgOrderValue: number }>('seller', 'sales', orders);
  const summaryCards = [
    { label: 'Gross sales', value: sales ? formatINR(sales.grossSales) : '—', icon: IndianRupee, hint: 'Excludes cancelled & returned' },
    { label: 'Orders', value: sales ? sales.totalOrders.toLocaleString('en-IN') : '—', icon: ShoppingCart, hint: 'All your orders, any status' },
    { label: 'Units sold', value: sales ? sales.unitsSold.toLocaleString('en-IN') : '—', icon: Package, hint: 'Excludes cancelled & returned' },
    { label: 'Avg. order value', value: sales ? formatINR(sales.avgOrderValue) : '—', icon: TrendingUp, hint: 'Gross sales per order' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold mb-2">Reports & Analytics</h1>
          <p className="text-muted-foreground">View detailed insights and export reports</p>
        </div>
        <Button onClick={exportCsv} disabled={exporting}>
          <Download className="h-4 w-4 mr-2" />
          {exporting ? 'Preparing…' : 'Export report'}
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {summaryCards.map(({ label, value, icon: Icon, hint }) => (
          <Card key={label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-2 text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Revenue trend */}
      <Card>
        <CardHeader>
          <CardTitle>Revenue — last 15 days</CardTitle>
        </CardHeader>
        <CardContent>
          {revenueData.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No revenue data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="reportRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} />
                <YAxis tickFormatter={(v: number) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                <Tooltip formatter={(value: number, name: string) => (name === 'revenue' ? formatINR(value) : value)} />
                <Area type="monotone" dataKey="revenue" stroke="#3b82f6" fill="url(#reportRevenue)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Products by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryData.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {loading ? 'Loading…' : 'No products yet'}
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={categoryData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="category" interval={0} angle={categoryData.length > 5 ? -20 : 0} textAnchor={categoryData.length > 5 ? 'end' : 'middle'} height={60} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="products" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Orders by Status</CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {loading ? 'Loading…' : 'No orders yet'}
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ status, count }) => `${status}: ${count}`}
                    outerRadius={90}
                    dataKey="count"
                    nameKey="status"
                  >
                    {statusData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transaction History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Recent transactions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable data={transactions} columns={transactionColumns} loading={loading} />
        </CardContent>
      </Card>
    </div>
  );
}
