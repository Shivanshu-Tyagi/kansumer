import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchSellers, updateSellerStatusThunk } from '../store/slices/sellerSlice';
import {
  CheckCircle,
  Ban,
  Eye,
  Star,
  Users,
  UserCheck,
  UserPlus,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';

export function Sellers() {
  const dispatch = useDispatch<AppDispatch>();
  const { sellers, loading } = useSelector((state: RootState) => state.seller);

  useEffect(() => {
    dispatch(fetchSellers());
  }, [dispatch]);

  const pendingSellers = sellers.filter((s) => s.sellerStatus === 'pending');
  const approvedSellers = sellers.filter((s) => s.sellerStatus === 'approved');
  const blockedSellers = sellers.filter((s) => s.sellerStatus === 'blocked');
  const flaggedSellers = sellers.filter((s) => s.slaRecord?.flaggedForReview);

  const handleApprove = async (id: string) => {
    try {
      await dispatch(updateSellerStatusThunk({ id, status: 'approved' })).unwrap();
      toast.success('Seller approved');
    } catch (error: any) {
      toast.error(error || 'Failed to approve seller');
    }
  };

  const handleBlock = async (id: string) => {
    try {
      await dispatch(updateSellerStatusThunk({ id, status: 'blocked' })).unwrap();
      toast.success('Seller blocked');
    } catch (error: any) {
      toast.error(error || 'Failed to block seller');
    }
  };

  const renderSellerTable = (sellerList: typeof sellers) => (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
            <TableHead className="font-semibold py-4">Seller Details</TableHead>
            <TableHead className="font-semibold">Business Info</TableHead>
            <TableHead className="font-semibold">Contact</TableHead>
            <TableHead className="font-semibold">Rating</TableHead>
            <TableHead className="font-semibold">Status</TableHead>
            <TableHead className="font-semibold text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sellerList.map((seller) => (
            <TableRow key={seller._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
              <TableCell className="py-4">
                  <div className="flex flex-col">
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-gray-900">{seller.name}</p>
                        {seller.slaRecord?.flaggedForReview && (
                          <span title={`${seller.slaRecord.dispatchViolationCount} dispatch SLA violations`}>
                            <ShieldAlert className="h-3.5 w-3.5 text-red-500" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">ID: {seller._id.slice(-6).toUpperCase()}</p>
                  </div>
              </TableCell>
              <TableCell>
                <p className="text-sm font-medium text-blue-600">{seller.businessName || 'Independent Seller'}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {seller.businessType ? seller.businessType.replace(/_/g, ' ') + ' · ' : ''}
                  Since {new Date(seller.createdAt).toLocaleDateString()}
                </p>
                {seller.onboarding && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
                      <div
                        className={`h-full rounded-full ${seller.onboarding.completionPercent >= 100 ? 'bg-green-500' : 'bg-amber-500'}`}
                        style={{ width: `${Math.min(100, seller.onboarding.completionPercent || 0)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-gray-600">
                      {seller.onboarding.completionPercent || 0}% ·{' '}
                      <span className="capitalize">{(seller.onboarding.status || 'draft').replace(/_/g, ' ')}</span>
                    </span>
                  </div>
                )}
              </TableCell>
              <TableCell>
                  <p className="text-sm text-gray-700">{seller.email}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{seller.phone || 'No phone'}</p>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <Star className="text-amber-400 fill-amber-400 h-3.5 w-3.5" />
                  <span className="text-sm font-semibold text-gray-900">{seller.rating?.toFixed(1) || '0.0'}</span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={
                  seller.sellerStatus === 'approved' ? 'default' : 
                  seller.sellerStatus === 'blocked' ? 'destructive' : 'secondary'
                } className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  {seller.sellerStatus}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex gap-2 justify-end">
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500">
                    <Eye className="h-4 w-4" />
                  </Button>
                  {seller.sellerStatus === 'pending' && (
                    <Button
                      onClick={() => handleApprove(seller._id)}
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 text-green-600 border-green-200 bg-green-50 hover:bg-green-100 hover:text-green-700"
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  )}
                  {seller.sellerStatus !== 'blocked' && (
                    <Button
                      onClick={() => handleBlock(seller._id)}
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 text-red-600 border-red-200 bg-red-50 hover:bg-red-100 hover:text-red-700"
                    >
                      <Ban className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
          {sellerList.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-20 text-center">
                <div className="flex flex-col items-center gap-2">
                  <Users className="h-8 w-8 text-gray-300" />
                  <p className="text-gray-500 font-medium text-sm">No sellers found in this category.</p>
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Seller Management</h1>
          <p className="text-sm text-gray-500 mt-1">Review and manage merchant applications and accounts.</p>
        </div>
        {loading && (
          <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
            <Loader2 className="h-4 w-4 animate-spin" />
            Updating list...
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-6">
          {[
              { label: 'Total Sellers', value: sellers.length, icon: Users, color: 'text-gray-900', bg: 'bg-gray-100' },
              { label: 'Approved', value: approvedSellers.length, icon: UserCheck, color: 'text-green-700', bg: 'bg-green-100' },
              { label: 'Pending Approval', value: pendingSellers.length, icon: UserPlus, color: 'text-amber-700', bg: 'bg-amber-100' },
              { label: 'Flagged for Review', value: flaggedSellers.length, icon: ShieldAlert, color: 'text-red-700', bg: 'bg-red-100' },
          ].map(stat => (
            <Card key={stat.label} className="border-gray-200 shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className={`h-10 w-10 ${stat.bg} ${stat.color} rounded-lg flex items-center justify-center`}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{stat.label}</p>
                    <p className={`text-2xl font-bold tracking-tight ${stat.color}`}>{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      <Tabs defaultValue="all" className="space-y-6">
        <TabsList className="bg-gray-100/50 p-1 rounded-xl border border-gray-200 flex w-full sm:w-fit h-auto gap-1">
          <TabsTrigger value="all" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">All Sellers</TabsTrigger>
          <TabsTrigger value="pending" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Pending</TabsTrigger>
          <TabsTrigger value="approved" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Approved</TabsTrigger>
          <TabsTrigger value="blocked" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">Blocked</TabsTrigger>
        </TabsList>

        <Card className="border-gray-200 shadow-sm overflow-hidden">
          <TabsContent value="all" className="m-0 outline-none">
            {renderSellerTable(sellers)}
          </TabsContent>

          <TabsContent value="pending" className="m-0 outline-none">
            {renderSellerTable(pendingSellers)}
          </TabsContent>

          <TabsContent value="approved" className="m-0 outline-none">
            {renderSellerTable(approvedSellers)}
          </TabsContent>

          <TabsContent value="blocked" className="m-0 outline-none">
            {renderSellerTable(blockedSellers)}
          </TabsContent>
        </Card>
      </Tabs>
    </div>
  );
}
