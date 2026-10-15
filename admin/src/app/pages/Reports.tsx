import { SortHead, useSort } from '../components/SortHeader';
import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchSalesReport, fetchProductReport } from '../store/slices/reportSlice';
import { Download, TrendingUp, BarChart3, PieChart, Loader2, IndianRupee, Layers } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';

export function Reports() {
  const dispatch = useDispatch<AppDispatch>();
  const { salesData, productData, loading } = useSelector((state: RootState) => state.report);
  const monthSort = useSort(salesData, {
    month: (r: any) => Date.parse(r.month) || r.month,
    revenue: (r: any) => r.revenue,
    orders: (r: any) => r.orders,
    avg: (r: any) => r.avgOrder,
  }, { revenue: 'desc', orders: 'desc', avg: 'desc' });
  const productSort = useSort(productData, {
    product: (r: any) => r.product,
    sold: (r: any) => r.sold,
    revenue: (r: any) => r.revenue,
  }, { sold: 'desc', revenue: 'desc' });

  useEffect(() => {
    dispatch(fetchSalesReport());
    dispatch(fetchProductReport());
  }, [dispatch]);

  const totalRevenue = salesData.reduce((acc, curr) => acc + curr.revenue, 0);
  const totalOrders = salesData.reduce((acc, curr) => acc + curr.orders, 0);
  const avgAOV = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  const exportCsv = () => {
    const rows = [['Month', 'Revenue', 'Orders'], ...salesData.map((r: any) => [r.month, r.revenue, r.orders])];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sales-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Reports & Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Detailed insights into your platform's performance.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" className="h-9" onClick={exportCsv} disabled={salesData.length === 0}>
            <Download className="h-4 w-4 mr-2" />
            Export sales CSV
          </Button>
        </div>
      </div>

      <Tabs defaultValue="sales" className="space-y-6">
        <TabsList className="bg-gray-100/50 p-1 rounded-xl border border-gray-200 flex w-full sm:w-fit h-auto gap-1">
          <TabsTrigger value="sales" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">
            <TrendingUp className="h-3.5 w-3.5 mr-2" />
            Sales Analysis
          </TabsTrigger>
          <TabsTrigger value="products" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">
            <Layers className="h-3.5 w-3.5 mr-2" />
            Product Insights
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="space-y-6 outline-none m-0 border-none">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
                { label: 'Sales (excl. cancelled & returned)', value: totalRevenue, icon: IndianRupee, color: 'text-blue-600', bg: 'bg-blue-50' },
                { label: 'Orders with sales', value: totalOrders, icon: BarChart3, color: 'text-green-600', bg: 'bg-green-50' },
                { label: 'Avg. Order Value', value: avgAOV, icon: PieChart, color: 'text-amber-600', bg: 'bg-amber-50' }
            ].map(stat => (
              <Card key={stat.label} className="border-gray-200 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className={`h-10 w-10 ${stat.bg} ${stat.color} rounded-lg flex items-center justify-center`}>
                      <stat.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{stat.label}</p>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl font-bold tracking-tight text-gray-900">
                          {stat.icon === IndianRupee ? `₹${stat.value.toLocaleString()}` : stat.value.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30">
              <CardTitle className="text-base font-semibold">Sales by month</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(value) => (value >= 1000 ? `₹${value / 1000}k` : `₹${value}`)} />
                    <Tooltip
                      cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: any) => [`₹${value.toLocaleString('en-IN')}`, 'Sales']}
                    />
                    {/* One bar per month: reads correctly whether there is one month of data or twelve */}
                    <Bar dataKey="revenue" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={72} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30">
              <CardTitle className="text-base font-semibold">Monthly Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                    <SortHead label="Month" sortKey="month" sort={monthSort.sort} onSort={monthSort.toggle} className="font-semibold py-4 pl-6" />
                    <SortHead label="Revenue" sortKey="revenue" sort={monthSort.sort} onSort={monthSort.toggle} className="font-semibold" />
                    <SortHead label="Orders" sortKey="orders" sort={monthSort.sort} onSort={monthSort.toggle} className="font-semibold" />
                    <SortHead label="Avg. Order Value" sortKey="avg" sort={monthSort.sort} onSort={monthSort.toggle} className="font-semibold pr-6" align="right" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthSort.rows.map((row) => (
                    <TableRow key={row.month} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                      <TableCell className="font-medium text-gray-900 py-4 pl-6">{row.month}</TableCell>
                      <TableCell className="font-semibold text-gray-900">₹{row.revenue.toLocaleString()}</TableCell>
                      <TableCell className="text-gray-500 font-medium">{row.orders}</TableCell>
                      <TableCell className="font-semibold text-blue-600 text-right pr-6">₹{row.avgOrder.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products" className="space-y-6 outline-none m-0 border-none">
          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30">
              <CardTitle className="text-base font-semibold">Best Selling Products</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={productData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis 
                      dataKey="product" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{fill: '#94a3b8', fontSize: 10}} 
                      dy={10}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{fill: '#94a3b8', fontSize: 12}} 
                    />
                    <Tooltip 
                      cursor={{fill: '#f1f5f9'}} 
                      contentStyle={{borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} 
                    />
                    <Bar dataKey="sold" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30">
              <CardTitle className="text-base font-semibold">Product Performance Details</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                    <SortHead label="Product Name" sortKey="product" sort={productSort.sort} onSort={productSort.toggle} className="font-semibold py-4 pl-6" />
                    <SortHead label="Units Sold" sortKey="sold" sort={productSort.sort} onSort={productSort.toggle} className="font-semibold" align="center" />
                    <SortHead label="Revenue Generated" sortKey="revenue" sort={productSort.sort} onSort={productSort.toggle} className="font-semibold pr-6" align="right" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productSort.rows.map((row) => (
                    <TableRow key={row.product} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                      <TableCell className="font-medium text-gray-900 py-4 pl-6">{row.product}</TableCell>
                      <TableCell className="text-center font-semibold text-blue-600">{row.sold}</TableCell>
                      <TableCell className="font-semibold text-right text-gray-900 pr-6">₹{row.revenue.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {loading && (
        <div className="fixed bottom-6 right-6 bg-white shadow-xl rounded-full px-4 py-2 border border-gray-100 flex items-center gap-2 text-blue-600 font-medium text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Updating reports...
        </div>
      )}
    </div>
  );
}
