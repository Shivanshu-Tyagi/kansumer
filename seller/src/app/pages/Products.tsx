import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProducts, deleteProduct, updateProduct } from '../store/slices/productsSlice';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Plus,
  Edit,
  Trash2,
  MoreVertical,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Package,
  Upload,
  Download,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { productAPI } from '../services/endpoints';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '../components/ui/badge';

import { categoryAPI } from '../services/endpoints';
import { CATEGORIES } from '../data/categories';
import { getImageUrl } from '../utils/imageHelper';

const statuses = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'true' },
  { label: 'Inactive', value: 'false' },
];

export function Products() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { items: products, loading } = useSelector((state: RootState) => state.products);
  // Every row belongs to this seller's one brand (see architecture spec §00: 1 seller = 1 brand)
  const { brand } = useSelector((state: RootState) => state.sellerBrand);

  const categoriesData = ['All', ...CATEGORIES.map(c => c.category)];
  const [search, setSearch] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('All');
  const [selectedStatus, setSelectedStatus] = React.useState('all');

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<{ totalRows: number; successful: number; failed: number; errors: { row: number; errors: string[] }[] } | null>(null);

  const downloadTemplate = () => {
    const headers = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug'];
    const example = ['Sample product', 'One-line summary', 'Full description', 'Automotive, Car & Accessories', '', 'SAMPLE-001', '499', '599', '250', '20', '0.5', 'kg', '', '', ''];
    const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const blob = new Blob([[headers, example].map((r) => r.map(quote).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'product-import-template.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const res = await productAPI.bulkUpload(file);
      setImportResult(res.data.data);
      if (res.data.data.successful) loadProducts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const [isDeleting, setIsDeleting] = React.useState(false);
  const [productToDelete, setProductToDelete] = React.useState<string | null>(null);
  const [productForAction, setProductForAction] = React.useState<any | null>(null);

  const loadProducts = React.useCallback(() => {
    dispatch(fetchProducts({
      search,
      category: selectedCategory === 'All' ? undefined : selectedCategory,
      isActive: selectedStatus === 'all' ? 'all' : selectedStatus,
    }));
  }, [dispatch, search, selectedCategory, selectedStatus]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      loadProducts();
    }, 500);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const handleDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    try {
      await dispatch(deleteProduct(productToDelete)).unwrap();
      toast.success('Product deleted successfully');
      setProductToDelete(null);
    } catch (error) {
      toast.error('Failed to delete product');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      await dispatch(updateProduct({ id, data: { isActive: !currentStatus } })).unwrap();
      toast.success(`Product ${!currentStatus ? 'activated' : 'deactivated'} successfully`);
      setProductForAction(null);
    } catch (error) {
      toast.error('Failed to update status');
    }
  };

  const columns = [
    {
      key: 'images',
      label: 'Image',
      render: (images: string[]) => (
        <img
          src={images?.[0] ? getImageUrl(images[0]) : '/placeholder.jpg'}
          alt="Product"
          className="h-12 w-12 rounded object-cover shadow-sm"
        />
      ),
    },
    {
      key: 'title',
      label: 'Product Name',
      render: (title: string) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{title}</span>
          <span className="text-xs text-muted-foreground">{brand?.name}</span>
        </div>
      ),
    },
    {
      key: 'sku',
      label: 'SKU',
      render: (sku: string) => <code className="text-xs font-mono bg-secondary px-1 rounded">{sku}</code>,
    },
    {
      key: 'category',
      label: 'Category',
    },
    {
      key: 'price',
      label: 'Price',
      render: (price: number) => price ? `₹${price.toLocaleString()}` : 'N/A',
    },
    {
      key: 'stock',
      label: 'Stock',
      render: (stock: number) => (
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${stock < 10 ? 'bg-[var(--destructive)]' : 'bg-[var(--success)]'}`} />
          <span className={stock < 10 ? 'text-[var(--destructive)] font-semibold' : ''}>
            {stock ?? 0}
          </span>
        </div>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      render: (isActive: boolean, row: any) =>
        row.status === 'rejected' ? (
          <div className="flex flex-col gap-1">
            <StatusBadge status="rejected" />
            {row.rejectionReason && (
              <span className="text-xs text-muted-foreground max-w-[200px]">{row.rejectionReason}</span>
            )}
          </div>
        ) : (
          <StatusBadge status={isActive ? 'active' : 'inactive'} />
        ),
    },
    {
      key: 'actions',
      label: '',
      render: (_: any, row: any) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 hover:bg-secondary rounded-full"
          onClick={() => setProductForAction(row)}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Products</h1>
          <p className="text-muted-foreground text-sm">Manage and monitor your product inventory across all categories.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImport} data-testid="import-file" />
          <Button variant="outline" onClick={downloadTemplate}>
            <Download className="h-4 w-4 mr-2" />
            Template
          </Button>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={importing}>
            <Upload className="h-4 w-4 mr-2" />
            {importing ? 'Importing…' : 'Import CSV / Excel'}
          </Button>
          <Button onClick={() => navigate('/products/add')} className="shadow-sm">
            <Plus className="h-4 w-4 mr-2" />
            Add Product
          </Button>
        </div>
      </div>

      {importResult && (
        <div className="rounded-xl border bg-white p-4 shadow-sm" role="status">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-medium">
              Imported {importResult.successful} of {importResult.totalRows} rows
              {importResult.failed > 0 && <span className="text-[var(--destructive)]"> — {importResult.failed} skipped</span>}
            </p>
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setImportResult(null)}>Dismiss</button>
          </div>
          {importResult.errors.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground max-h-48 overflow-auto">
              {importResult.errors.flatMap((r) => r.errors).map((msg, i) => <li key={i}>{msg}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="bg-white p-4 rounded-xl border shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search products by name, brand or SKU..."
              className="pl-10 h-10 w-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 w-full md:w-auto">
            <span className="text-sm font-medium text-muted-foreground flex items-center gap-1 shrink-0">
              <Filter className="h-3 w-3" /> Status:
            </span>
            {statuses.map((status) => (
              <Badge
                key={status.value}
                variant={selectedStatus === status.value ? 'default' : 'outline'}
                className="cursor-pointer transition-all hover:bg-primary/90"
                onClick={() => setSelectedStatus(status.value)}
              >
                {status.label}
              </Badge>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-sm font-medium text-muted-foreground shrink-0">Categories:</span>
          {categoriesData.map((cat) => (
            <Badge
              key={cat}
              variant={selectedCategory === cat ? 'secondary' : 'outline'}
              className={`cursor-pointer whitespace-nowrap px-3 py-1 ${selectedCategory === cat
                  ? 'bg-[var(--info)]/10 text-[var(--info)] border-[var(--info)]/25 hover:bg-[var(--info)]/15'
                  : 'hover:bg-secondary'
                }`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </Badge>
          ))}
        </div>
      </div>

      <DataTable data={products} columns={columns} loading={loading} />

      {/* Main Action Modal */}
      <Modal
        isOpen={!!productForAction}
        onClose={() => setProductForAction(null)}
        title="Product Actions"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg mb-6">
            <div className="h-10 w-10 bg-white rounded border flex items-center justify-center">
              <Package className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium text-foreground">{productForAction?.title}</p>
              <p className="text-xs text-muted-foreground">{productForAction?.sku}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <Button
              variant="outline"
              className="justify-start h-12 text-base"
              onClick={() => {
                navigate(`/products/edit/${productForAction._id}`);
                setProductForAction(null);
              }}
            >
              <Edit className="mr-3 h-5 w-5 text-[var(--info)]" /> Edit Product Details
            </Button>

            <Button
              variant="outline"
              className="justify-start h-12 text-base"
              onClick={() => handleToggleStatus(productForAction._id, productForAction.isActive)}
            >
              {productForAction?.isActive ? (
                <>
                  <XCircle className="mr-3 h-5 w-5 text-[var(--warning)]" /> Deactivate Product
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-3 h-5 w-5 text-[var(--success)]" /> Activate Product
                </>
              )}
            </Button>

            <div className="pt-2">
              <Button
                variant="outline"
                className="justify-start h-12 text-base w-full text-[var(--destructive)] hover:bg-[var(--destructive)]/5 hover:text-[var(--destructive)] hover:border-[var(--destructive)]/25"
                onClick={() => {
                  setProductToDelete(productForAction._id);
                  setProductForAction(null);
                }}
              >
                <Trash2 className="mr-3 h-5 w-5" /> Delete Product
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        title="Confirm Deletion"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setProductToDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Product'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-center py-4">
          <div className="h-16 w-16 bg-[var(--destructive)]/10 text-[var(--destructive)] rounded-full flex items-center justify-center mx-auto mb-4">
            <Trash2 className="h-8 w-8" />
          </div>
          <p className="text-lg font-semibold text-foreground">Are you absolutely sure?</p>
          <p className="text-muted-foreground">
            This action cannot be undone. This product will be wiped from your store forever.
          </p>
        </div>
      </Modal>
    </div>
  );
}
