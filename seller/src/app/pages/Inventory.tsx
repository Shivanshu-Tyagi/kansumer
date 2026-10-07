import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProducts, updateProduct } from '../store/slices/productsSlice';
import { DataTable } from '../components/DataTable';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { AlertCircle, Edit, Search, Filter, Package, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '../components/ui/card';
import { Modal } from '../components/Modal';
import { Badge } from '../components/ui/badge';
import { CATEGORIES } from '../data/categories';

const categories = ['All', ...CATEGORIES.map((c) => c.category)];

export function Inventory() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: products, loading } = useSelector((state: RootState) => state.products);
  // Every row belongs to this seller's one brand (see architecture spec §00: 1 seller = 1 brand)
  const { brand } = useSelector((state: RootState) => state.sellerBrand);
  
  const [selectedProduct, setSelectedProduct] = React.useState<any>(null);
  const [newStock, setNewStock] = React.useState('');
  const [newThreshold, setNewThreshold] = React.useState('');
  
  const [search, setSearch] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('All');
  const [showLowStockOnly, setShowLowStockOnly] = React.useState(false);

  const loadProducts = React.useCallback(() => {
    dispatch(fetchProducts({
      search,
      category: selectedCategory === 'All' ? undefined : selectedCategory,
    }));
  }, [dispatch, search, selectedCategory]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      loadProducts();
    }, 500);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const [variantStocks, setVariantStocks] = React.useState<Record<string, string>>({});

  const handleUpdateStock = async () => {
    const hasVariants = !!selectedProduct?.variants?.length;
    if (selectedProduct && (hasVariants || newStock !== '')) {
      try {
        // A product with variants is stocked per variant (its total is derived
        // by the server) — sending a single `stock` would be ignored.
        const stockFields = hasVariants
          ? {
              variants: selectedProduct.variants.map((v: any) => ({
                _id: v._id,
                sku: v.sku,
                optionValues: v.optionValues,
                price: v.price,
                stock: Math.max(0, parseInt(variantStocks[v._id] ?? String(v.stock), 10) || 0),
              })),
            }
          : { stock: parseInt(newStock) };
        await dispatch(updateProduct({
          id: selectedProduct._id,
          data: {
            ...stockFields,
            ...(newThreshold !== '' ? { lowStockThreshold: parseInt(newThreshold) } : {}),
          },
        })).unwrap();
        toast.success('Stock updated successfully');
        setSelectedProduct(null);
        setNewStock('');
        setNewThreshold('');
      } catch (error) {
        toast.error('Failed to update stock');
      }
    }
  };

  const openUpdateDialog = (product: any) => {
    setSelectedProduct(product);
    setNewStock(product.stock.toString());
    setVariantStocks(Object.fromEntries((product.variants || []).map((v: any) => [v._id, String(v.stock)])));
    setNewThreshold((product.lowStockThreshold ?? 10).toString());
  };

  const isLowStock = (p: any) => p.stock <= (p.lowStockThreshold ?? 10);
  const lowStockProductsInDisplay = products.filter(isLowStock);

  const displayProducts = showLowStockOnly
    ? products.filter(isLowStock)
    : products;

  const columns = [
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
      key: 'stock',
      label: 'Current Stock',
      render: (stock: number, row: any) => (
        <div className="flex items-center gap-2">
          {isLowStock(row) ? (
            <Badge variant="destructive" className="h-6 px-2">
              <AlertTriangle className="h-3 w-3 mr-1" /> Low: {stock}
            </Badge>
          ) : (
            <Badge variant="secondary" className="h-6 px-2 bg-[var(--success)]/10 text-[var(--success)] hover:bg-[var(--success)]/10">
              {stock} units
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (_: any, row: any) => (
        <Button variant="outline" size="sm" onClick={() => openUpdateDialog(row)} className="h-8 shadow-sm">
          <Edit className="h-4 w-4 mr-2" />
          Update Stock
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Inventory Management</h1>
          <p className="text-muted-foreground text-sm">Monitor and update your product stock levels across your entire store.</p>
        </div>
      </div>

      {lowStockProductsInDisplay.length > 0 && !showLowStockOnly && (
        <Card className="border-[var(--warning)]/25 bg-[var(--warning)]/5 shadow-none">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-[var(--warning)]/10 rounded-full flex items-center justify-center text-[var(--warning)] shrink-0">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-semibold text-[var(--warning)]">Low Stock Alert</p>
                  <p className="text-sm text-[var(--warning)]">
                    You have {lowStockProductsInDisplay.length} product{lowStockProductsInDisplay.length === 1 ? '' : 's'} at or below its restock threshold.
                  </p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                className="bg-white border-[var(--warning)]/25 text-[var(--warning)] hover:bg-[var(--warning)]/10"
                onClick={() => setShowLowStockOnly(true)}
              >
                View Low Stock Items
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters Area */}
      <div className="bg-white p-4 rounded-xl border shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, brand or SKU..."
              className="pl-10 h-10 w-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
             <span className="text-sm font-medium text-muted-foreground flex items-center gap-1">
               <Filter className="h-3 w-3" /> View:
             </span>
             <Badge
               variant={!showLowStockOnly ? 'default' : 'outline'}
               className="cursor-pointer"
               onClick={() => setShowLowStockOnly(false)}
             >
               All Items
             </Badge>
             <Badge
               variant={showLowStockOnly ? 'destructive' : 'outline'}
               className="cursor-pointer"
               onClick={() => setShowLowStockOnly(true)}
             >
               Low Stock
             </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-sm font-medium text-muted-foreground shrink-0">Categories:</span>
          {categories.map((cat) => (
            <Badge
              key={cat}
              variant={selectedCategory === cat ? 'secondary' : 'outline'}
              className={`cursor-pointer whitespace-nowrap px-3 py-1 ${
                selectedCategory === cat 
                ? 'bg-[var(--info)]/10 text-[var(--info)] border-[var(--info)]/25' 
                : 'hover:bg-secondary text-muted-foreground'
              }`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </Badge>
          ))}
        </div>
      </div>

      <DataTable data={displayProducts} columns={columns} loading={loading} />

      <Modal
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        title="Update Product Stock"
        footer={
          <div className="flex gap-2 w-full sm:justify-end">
            <Button variant="outline" onClick={() => setSelectedProduct(null)}>
              Cancel
            </Button>
            <Button onClick={handleUpdateStock} className="min-w-[120px]">
              Save Changes
            </Button>
          </div>
        }
      >
        {selectedProduct && (
          <div className="space-y-6">
            <div className="flex items-center gap-4 p-4 bg-secondary/50 rounded-xl border">
              <div className="h-12 w-12 bg-white rounded-lg border flex items-center justify-center">
                <Package className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground truncate">{selectedProduct.title}</p>
                <p className="text-xs text-muted-foreground font-mono">{selectedProduct.sku}</p>
              </div>
            </div>

            {selectedProduct.variants?.length ? (
              <div className="space-y-3">
                <p className="text-sm font-medium">Stock per variant</p>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {selectedProduct.variants.map((v: any) => {
                    const label = Object.values(v.optionValues || {}).join(' / ');
                    return (
                      <div key={v._id} className="flex items-center gap-3 rounded-lg border p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{label}</p>
                          <p className="font-mono text-xs text-muted-foreground">{v.sku}</p>
                        </div>
                        <Input
                          aria-label={`Stock for ${label}`}
                          type="number"
                          min="0"
                          className="h-10 w-24"
                          value={variantStocks[v._id] ?? ''}
                          onChange={(e) => setVariantStocks({ ...variantStocks, [v._id]: e.target.value })}
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs italic text-muted-foreground">
                  Total across variants: {Object.values(variantStocks).reduce((sum, v) => sum + (parseInt(v, 10) || 0), 0)}
                </p>
              </div>
            ) : (
              <>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 border rounded-lg bg-secondary/50">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Current Stock</p>
                <p className="text-2xl font-bold text-foreground">{selectedProduct.stock}</p>
              </div>
              <div className="p-3 border rounded-lg bg-[var(--info)]/5 border-[var(--info)]/20">
                <p className="text-xs text-[var(--info)] uppercase tracking-wider mb-1">Net Change</p>
                <p className={`text-2xl font-bold ${parseInt(newStock) - selectedProduct.stock >= 0 ? 'text-[var(--success)]' : 'text-[var(--destructive)]'}`}>
                  {newStock !== '' ? (parseInt(newStock) - selectedProduct.stock > 0 ? '+' : '') + (parseInt(newStock) - selectedProduct.stock) : '0'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="newStock" className="text-sm font-medium">New Stock Quantity</Label>
              <Input
                id="newStock"
                type="number"
                placeholder="Enter new quantity..."
                className="h-12 text-lg font-medium"
                autoFocus
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
              />
              <p className="text-xs text-muted-foreground italic">This will overwrite the current stock value in the database.</p>
            </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="newThreshold" className="text-sm font-medium">Low Stock Threshold</Label>
              <Input
                id="newThreshold"
                type="number"
                min="0"
                placeholder="10"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
              />
              <p className="text-xs text-muted-foreground italic">You'll get an email the moment an order takes stock to or below this number.</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
