import { SortHead, useSort } from '../components/SortHeader';
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { userAPI, orderAPI } from '../services/api';
import { Badge } from '../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { ArrowLeft, Mail, Phone, MapPin, History, ShoppingBag, Loader2, User as UserIcon, Calendar, IndianRupee } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';

export function UserDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const orderSort = useSort(orders, {
    id: (o: any) => o.orderNumber || o._id,
    status: (o: any) => o.orderStatus || '',
    amount: (o: any) => o.finalAmount || 0,
    date: (o: any) => new Date(o.createdAt).getTime(),
  }, { amount: 'desc', date: 'desc' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!id) return;
        const [userRes, ordersRes] = await Promise.all([
          userAPI.getById(id),
          orderAPI.getAll({ userId: id })
        ]);
        setUser(userRes.data.data);
        setOrders(ordersRes.data.orders || ordersRes.data || []);
      } catch (error) {
        console.error('Failed to fetch user details', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  if (loading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-gray-500">Loading customer details...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="h-16 w-16 rounded-full bg-red-50 flex items-center justify-center text-red-600">
          <UserIcon className="h-8 w-8" />
        </div>
        <p className="text-lg font-semibold text-gray-900">User not found</p>
        <Button onClick={() => navigate('/users')}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button 
          variant="outline" 
          size="icon" 
          onClick={() => navigate('/users')}
          className="h-10 w-10 rounded-xl border-gray-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">User Details</h1>
          <p className="text-sm text-gray-500 mt-1">Detailed overview of customer profile and activity.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Card */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardContent className="p-8">
              <div className="flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-full bg-blue-50 border-4 border-white shadow-md flex items-center justify-center text-blue-600 text-2xl font-bold mb-4 uppercase">
                  {user.name.charAt(0)}
                </div>
                <h2 className="text-xl font-bold text-gray-900">{user.name}</h2>
                <Badge variant={user.isActive ? 'default' : 'destructive'} className="mt-3 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  {user.isActive ? 'Active' : 'Blocked'}
                </Badge>
              </div>

              <div className="space-y-4 pt-8 mt-8 border-t border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Email Address</p>
                    <p className="text-sm font-semibold text-gray-900 truncate">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Phone Number</p>
                    <p className="text-sm font-semibold text-gray-900">{user.phone || 'N/A'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Member Since</p>
                    <p className="text-sm font-semibold text-gray-900">{new Date(user.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-4">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-600" />
                Shipping Address
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {user.address ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Street</p>
                    <p className="text-sm font-medium text-gray-900">{user.address.street}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">City</p>
                      <p className="text-sm font-medium text-gray-900">{user.address.city}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">State</p>
                      <p className="text-sm font-medium text-gray-900">{user.address.state}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Postal Code</p>
                    <p className="text-sm font-medium text-gray-900">{user.address.zipCode}</p>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center">
                  <p className="text-xs text-gray-400 italic">No address provided</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Order History */}
        <div className="lg:col-span-2">
          <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-6">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <History className="h-4 w-4 text-blue-600" />
                  Order History
                </CardTitle>
                <Badge variant="secondary" className="font-semibold">
                  {orders.length} Total Orders
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                      <SortHead label="Order ID" sortKey="id" sort={orderSort.sort} onSort={orderSort.toggle} className="font-semibold py-4 pl-6 text-xs uppercase tracking-wider" />
                      <SortHead label="Status" sortKey="status" sort={orderSort.sort} onSort={orderSort.toggle} className="font-semibold text-xs uppercase tracking-wider" />
                      <SortHead label="Amount" sortKey="amount" sort={orderSort.sort} onSort={orderSort.toggle} className="font-semibold text-xs uppercase tracking-wider" />
                      <SortHead label="Date" sortKey="date" sort={orderSort.sort} onSort={orderSort.toggle} className="font-semibold pr-6 text-xs uppercase tracking-wider" align="right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orderSort.rows.map((order) => (
                      <TableRow key={order._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                        <TableCell className="py-4 pl-6">
                          <p className="text-xs font-bold text-blue-600">
                            #{order.orderNumber || order._id.slice(-8).toUpperCase()}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={order.orderStatus === 'delivered' ? 'default' : 'secondary'} className="rounded-full px-2 py-0 text-[10px] font-bold uppercase tracking-wider">
                            {order.orderStatus}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-0.5 font-bold text-gray-900 text-sm">
                            <IndianRupee className="h-3 w-3" />
                            {order.finalAmount?.toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell className="text-right pr-6 text-xs font-medium text-gray-500">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                    {orders.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="py-20 text-center">
                          <ShoppingBag className="h-10 w-10 text-gray-200 mx-auto mb-4" />
                          <p className="text-sm font-medium text-gray-400">No orders found for this user.</p>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
