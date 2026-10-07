import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchProducts, updateProductStatusThunk } from '../store/slices/productSlice';
import { CheckCircle, XCircle, Eye, Package, Loader2, IndianRupee, Store, Filter, Search } from 'lucide-react';
import { Button } from '../components/ui/button';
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
import { categoryAPI } from '../services/api';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { CATEGORIES } from '../data/categories';
import { toast } from 'sonner';
import { getImageUrl } from '../utils/imageHelper';

export function Products() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { products, loading } = useSelector((state: RootState) => state.product);
  const categories = ['All', ...CATEGORIES.map(c => c.category)];
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{ id: string; title: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(fetchProducts({
        category: selectedCategory === 'All' ? undefined : selectedCategory,
        search: search || undefined,
        isActive: 'all'
      }));
    }, 300);
    return () => clearTimeout(timer);
  }, [dispatch, selectedCategory, search]);

  const pendingProducts = products.filter((p) => p.status === 'pending');
  const approvedProducts = products.filter((p) => p.status === 'approved');
  const rejectedProducts = products.filter((p) => p.status === 'rejected');

  const handleApprove = async (id: string) => {
    try {
      await dispatch(updateProductStatusThunk({ id, status: 'approved' })).unwrap();
      toast.success('Product approved');
    } catch (error: any) {
      toast.error(error || 'Failed to approve product');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || !rejectReason.trim()) return;
    try {
      await dispatch(updateProductStatusThunk({ id: rejectTarget.id, status: 'rejected', reason: rejectReason.trim() })).unwrap();
      toast.success('Product rejected — the seller can see your reason');
      setRejectTarget(null);
      setRejectReason('');
    } catch (error: any) {
      toast.error(error || 'Failed to reject product');
    }
  };

  const renderProductTable = (productList: typeof products) => (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
            <TableHead className="font-semibold py-4">Product</TableHead>
            <TableHead className="font-semibold">SKU</TableHead>
            <TableHead className="font-semibold">Seller</TableHead>
            <TableHead className="font-semibold">Price</TableHead>
            <TableHead className="font-semibold text-center">Stock</TableHead>
            <TableHead className="font-semibold text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {productList?.map((product) => (
            <TableRow key={product._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
              <TableCell className="py-4">
                <div className="flex items-center gap-3">
                  <img
                    src={product.images?.[0] ? getImageUrl(product.images[0]) : 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=200&h=200&fit=crop'}
                    alt={product.title}
                    className="w-12 h-12 rounded-lg object-cover border border-gray-200"
                  />
                  <div className="flex flex-col">
                    <p className="font-semibold text-gray-900 line-clamp-1">{product.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{product.brand?.name || 'No brand'} | {product.category}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                  {product.sku}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Store className="h-3.5 w-3.5 text-blue-600" />
                  <p className="text-sm font-medium text-blue-600 truncate max-w-[120px]">
                    {product.seller?.businessName || 'Independent'}
                  </p>
                </div>
                <p className="text-[10px] text-gray-500 ml-5 truncate max-w-[120px]">{product.seller?.email}</p>
              </TableCell>
              <TableCell className="font-semibold text-gray-900">
                <div className="flex items-center gap-0.5">
                  <IndianRupee className="h-3.5 w-3.5" />
                  {product.price?.toLocaleString()}
                </div>
              </TableCell>
              <TableCell className="text-center">
                <div className="flex flex-col items-center">
                  <span className={`text-sm font-semibold ${product.stock < 10 ? 'text-red-500' : 'text-gray-900'}`}>
                    {product.stock}
                  </span>
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider font-medium">Units</span>
                </div>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => navigate(`/products/${product._id}`)}
                    className="h-8 w-8 text-gray-500 border-gray-200"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  {product.status !== 'approved' && (
                    <Button
                      onClick={() => handleApprove(product._id)}
                      variant="outline"
                      size="icon"
                      title="Approve"
                      className="h-8 w-8 text-green-600 border-green-200 bg-green-50 hover:bg-green-100"
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  )}
                  {product.status !== 'rejected' && (
                    <Button
                      onClick={() => { setRejectTarget({ id: product._id, title: product.title }); setRejectReason(''); }}
                      variant="outline"
                      size="icon"
                      title="Reject"
                      className="h-8 w-8 text-red-600 border-red-200 bg-red-50 hover:bg-red-100"
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
          {productList.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-20 text-center">
                <div className="flex flex-col items-center gap-2">
                  <Package className="h-8 w-8 text-gray-300" />
                  <p className="text-gray-500 font-medium">No products found</p>
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Products</h1>
          <p className="text-sm text-gray-500 mt-1">Review and manage marketplace product listings.</p>
        </div>
        {loading && (
          <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing...
          </div>
        )}
      </div>

      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-4 mb-6">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search products..."
              className="pl-10 h-10 w-full rounded-xl border-gray-200"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-widest shrink-0 mr-2 flex items-center gap-1">
            <Filter className="h-3 w-3" /> Filters:
          </span>
          {categories.map((cat) => (
            <Badge
              key={cat}
              variant={selectedCategory === cat ? 'default' : 'outline'}
              className={`cursor-pointer whitespace-nowrap px-3 py-1 rounded-lg text-[10px] uppercase tracking-wider font-bold transition-all ${selectedCategory === cat
                  ? 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-500/20'
                  : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-500'
                }`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </Badge>
          ))}
        </div>
      </div>

      <Tabs defaultValue="approved" className="space-y-6">
        <TabsList className="bg-gray-100/50 p-1 rounded-xl border border-gray-200 flex w-full sm:w-fit h-auto gap-1">
          <TabsTrigger value="pending" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">
            Pending ({pendingProducts.length})
          </TabsTrigger>
          <TabsTrigger value="approved" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">
            Approved ({approvedProducts.length})
          </TabsTrigger>
          <TabsTrigger value="rejected" className="flex-1 sm:px-6 rounded-lg font-semibold py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm text-xs transition-all">
            Rejected ({rejectedProducts.length})
          </TabsTrigger>
        </TabsList>

        <Card className="border-gray-200 shadow-sm overflow-hidden outline-none">
          <TabsContent value="pending" className="m-0 border-none">
            {renderProductTable(pendingProducts)}
          </TabsContent>

          <TabsContent value="approved" className="m-0 border-none">
            {renderProductTable(approvedProducts)}
          </TabsContent>

          <TabsContent value="rejected" className="m-0 border-none">
            {renderProductTable(rejectedProducts)}
          </TabsContent>
        </Card>
      </Tabs>

      <Dialog open={!!rejectTarget} onOpenChange={(open) => { if (!open) setRejectTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject product</DialogTitle>
            <DialogDescription>
              "{rejectTarget?.title}" will be hidden from the storefront and can no longer be bought. The seller will see your reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            maxLength={500}
            placeholder="e.g. Images don't match the product description"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={!rejectReason.trim()} onClick={handleReject}>Reject product</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
