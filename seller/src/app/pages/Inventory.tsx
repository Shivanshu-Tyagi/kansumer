import React from 'react';
import { useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { WarehouseStock, StockCells, StockItem, activeWarehouses, cellsFromRows, rowsFromCells, cellKey, totalFor } from '../components/WarehouseStock';
import { toast } from 'sonner';
import { AlertTriangle, Boxes, Layers, Package, PackageX, Search, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Skeleton } from '../components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Modal } from '../components/Modal';
import { StatTiles } from '../components/StatTiles';
import { ExportButton } from '../components/ExportButton';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { productAPI } from '../services/endpoints';
import { CATEGORIES } from '../data/categories';
import { getImageUrl } from '../utils/imageHelper';
import { useDebounced, useProductPage } from '../hooks/useProductPage';
import { useScreenStats } from '../hooks/useScreenStats';

type StockFilter = 'all' | 'low' | 'out';
type SortKey = 'stockAsc' | 'stockDesc' | 'title' | 'titleDesc' | 'alertAsc' | 'alertDesc';

const PAGE_SIZE = 20;
const SORTS: Record<SortKey, { sortBy: string; sortOrder: 'asc' | 'desc' }> = {
  stockAsc: { sortBy: 'stock', sortOrder: 'asc' },
  stockDesc: { sortBy: 'stock', sortOrder: 'desc' },
  title: { sortBy: 'title', sortOrder: 'asc' },
  titleDesc: { sortBy: 'title', sortOrder: 'desc' },
  alertAsc: { sortBy: 'lowStockThreshold', sortOrder: 'asc' },
  alertDesc: { sortBy: 'lowStockThreshold', sortOrder: 'desc' },
};

function Thumb({ p }: { p: any }) {
  return (
    <div className="h-10 w-10 shrink-0 rounded-md border bg-secondary overflow-hidden flex items-center justify-center text-muted-foreground">
      {p.images?.[0] ? <img src={getImageUrl(p.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Package className="h-4 w-4" />}
    </div>
  );
}

function Sub({ p }: { p: any }) {
  return (
    <p className="text-xs text-muted-foreground truncate">
      <span className="font-mono">{p.sku}</span>
      {p.variants?.length > 0 && (
        <span className="inline-flex items-center gap-1 ml-2">
          <Layers className="h-3 w-3" />
          {p.variants.length} variants
        </span>
      )}
    </p>
  );
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function Inventory() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const profile = useSelector((state: RootState) => state.onboarding.profile);
  const warehouses = activeWarehouses(profile);
  const warehouseName = (id: string) => (profile?.pickupLocations || []).find((l: any) => l.locationId === id)?.name || 'Removed warehouse';
  React.useEffect(() => {
    if (!profile) dispatch(fetchOnboarding());
  }, [dispatch, profile]);
  const [warehouse, setWarehouse] = React.useState('all');

  const [filter, setFilter] = React.useState<StockFilter>('all');
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  // Needs-attention first: the page's job is to find what to restock
  const [sort, setSort] = React.useState<SortKey>('stockAsc');
  const [pageState, setPageState] = React.useState({ key: '', page: 1 });

  const debouncedSearch = useDebounced(search);
  const filterKey = [filter, debouncedSearch, category, sort, warehouse].join('|');
  const page = pageState.key === filterKey ? pageState.page : 1;
  const goPage = (n: number) => setPageState({ key: filterKey, page: n });

  const params = React.useMemo(
    () => ({
      isActive: 'all',
      stock: filter === 'all' ? undefined : filter,
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
      category: category === 'all' ? undefined : category,
      warehouse: warehouse === 'all' ? undefined : warehouse,
      ...SORTS[sort],
    }),
    [filter, page, debouncedSearch, category, sort, warehouse]
  );
  const { data, fetching, error, reload } = useProductPage(params);
  const products = data?.products ?? [];
  const pagination = data?.pagination;
  const firstLoad = !data && fetching;
  const refreshing = !!data && fetching;
  const stats = useScreenStats<{ products: number; units: number; stockValue: number; lowStock: number; outOfStock: number }>('seller', 'inventory', data);

  // ---- update-stock dialog ---------------------------------------------------
  const [selectedProduct, setSelectedProduct] = React.useState<any>(null);
  const [newStock, setNewStock] = React.useState('');
  const [newThreshold, setNewThreshold] = React.useState('');
  const [variantStocks, setVariantStocks] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  const [dlgCells, setDlgCells] = React.useState<StockCells>({});
  // What the dialog is stocking: the product itself, or each of its variants
  const dlgItems = (product: any): StockItem[] =>
    product?.variants?.length ? product.variants.map((v: any) => ({ key: v._id, label: Object.values(v.optionValues || {}).join(' / ') })) : [{ key: 'plain', label: '' }];
  const dlgSkuOf = (product: any) => (k: string) => (product?.variants?.length ? product.variants.find((v: any) => v._id === k)?.sku ?? null : null);

  const openUpdateDialog = (product: any) => {
    if (warehouses.length) {
      const rows = product.stockByLocation || [];
      let cells: StockCells;
      if (rows.length) cells = cellsFromRows(dlgItems(product), rows, dlgSkuOf(product));
      else {
        // listed before warehouses existed: its stock sits in the default warehouse until the seller splits it
        cells = {};
        if (product.variants?.length) product.variants.forEach((v: any) => { cells[cellKey(v._id, warehouses[0].locationId)] = String(v.stock); });
        else cells[cellKey('plain', warehouses[0].locationId)] = String(product.stock);
      }
      setDlgCells(cells);
    }
    setSelectedProduct(product);
    setNewStock(product.stock.toString());
    setVariantStocks(Object.fromEntries((product.variants || []).map((v: any) => [v._id, String(v.stock)])));
    setNewThreshold((product.lowStockThreshold ?? 10).toString());
  };

  const handleUpdateStock = async () => {
    const hasVariants = !!selectedProduct?.variants?.length;
    if (!selectedProduct || (!warehouses.length && !hasVariants && newStock === '')) return;
    setSaving(true);
    try {
      if (warehouses.length) {
        const res = rowsFromCells(dlgItems(selectedProduct), warehouses, dlgCells, dlgSkuOf(selectedProduct));
        if ('error' in res) {
          toast.error(res.error);
          return;
        }
        // Stock held in a warehouse that has since been removed isn't shown; keep it rather than lose it
        const shown = new Set(warehouses.map((w) => w.locationId));
        const kept = (selectedProduct.stockByLocation || []).filter((r: any) => !shown.has(r.locationId));
        await productAPI.update(selectedProduct._id, {
          stockByLocation: [...res.rows, ...kept.map((r: any) => ({ locationId: r.locationId, variantSku: r.variantSku || null, stock: r.stock }))],
          ...(newThreshold !== '' ? { lowStockThreshold: parseInt(newThreshold) } : {}),
        });
        toast.success('Stock updated');
        setSelectedProduct(null);
        setNewThreshold('');
        reload();
        return;
      }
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
      await productAPI.update(selectedProduct._id, {
        ...stockFields,
        ...(newThreshold !== '' ? { lowStockThreshold: parseInt(newThreshold) } : {}),
      });
      toast.success('Stock updated');
      setSelectedProduct(null);
      setNewStock('');
      setNewThreshold('');
      reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update stock');
    } finally {
      setSaving(false);
    }
  };

  // ---- derived UI ------------------------------------------------------------
  const nameSort = sort === 'title' ? 'asc' : sort === 'titleDesc' ? 'desc' : null;
  const alertSort = sort === 'alertAsc' ? 'asc' : sort === 'alertDesc' ? 'desc' : null;
  const stockSort = sort === 'stockAsc' ? 'asc' : sort === 'stockDesc' ? 'desc' : null;
  const filtersActive = !!search || category !== 'all' || warehouse !== 'all';
  const from = pagination && pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const to = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;
  const dim = `transition-opacity duration-200 ${refreshing ? 'opacity-60' : 'opacity-100'}`;

  // Units of this product in the warehouse being looked at (all of them when none is chosen)
  const unitsIn = (p: any) =>
    warehouse === 'all' ? p.stock : (p.stockByLocation || []).filter((r: any) => r.locationId === warehouse).reduce((n: number, r: any) => n + r.stock, 0);
  const stockLabel = (p: any) => {
    const units = unitsIn(p);
    const out = units <= 0;
    const low = !out && units <= (p.lowStockThreshold ?? 10);
    return (
      <span className={`tabular-nums ${out ? 'text-[var(--destructive)]' : low ? 'text-[var(--warning)]' : ''}`}>
        {out ? 'Out of stock' : low ? `${units} · low` : `${units} in stock`}
      </span>
    );
  };
  // "Jaipur 6 · Delhi 4" under the total, when a product is held in more than one place
  const splitLine = (p: any) => {
    if (warehouse !== 'all') return null;
    const byLoc = new Map<string, number>();
    for (const r of p.stockByLocation || []) byLoc.set(r.locationId, (byLoc.get(r.locationId) || 0) + r.stock);
    if (byLoc.size < 2) return null;
    return <span className="block text-xs text-muted-foreground">{[...byLoc].map(([id, n]) => `${warehouseName(id)} ${n}`).join(' · ')}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Inventory</h1>
          <p className="text-muted-foreground text-sm">See what's running low and update stock levels.</p>
        </div>
        <ExportButton
          path="/products/export/inventory"
          fallbackName="inventory.csv"
          label="Export"
          params={{ search: debouncedSearch || undefined, category: category === 'all' ? undefined : category, stock: filter === 'all' ? undefined : filter }}
        />
      </div>

      {/* The tiles are the filter: one place to look, no separate chips */}
      <StatTiles
        tiles={[
          { label: 'All products', value: stats?.products, hint: stats ? `${stats.units.toLocaleString('en-IN')} units · ${inr(stats.stockValue)}` : undefined, icon: Boxes, tone: 'neutral', onClick: () => setFilter('all'), active: filter === 'all' },
          { label: 'Low stock', value: stats?.lowStock, hint: 'At or below restock level', icon: AlertTriangle, tone: (stats?.lowStock ?? 0) > 0 ? 'warning' : 'neutral', onClick: () => setFilter(filter === 'low' ? 'all' : 'low'), active: filter === 'low' },
          { label: 'Out of stock', value: stats?.outOfStock, hint: "Can't be bought right now", icon: PackageX, tone: (stats?.outOfStock ?? 0) > 0 ? 'danger' : 'neutral', onClick: () => setFilter(filter === 'out' ? 'all' : 'out'), active: filter === 'out' },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name or SKU…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {warehouses.length > 0 && (
            <Select value={warehouse} onValueChange={setWarehouse}>
              <SelectTrigger className="h-10 md:w-[200px]" aria-label="Filter by warehouse">
                <SelectValue placeholder="All warehouses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All warehouses</SelectItem>
                {warehouses.map((w) => (
                  <SelectItem key={w.locationId} value={w.locationId}>{w.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-10 md:w-[240px]">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c.category} value={c.category}>{c.category}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="relative">
          <div className={`absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-200 ${refreshing ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
            <div className="h-full w-1/3 bg-[var(--accent)] animate-[slide_1.1s_ease-in-out_infinite]" />
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="pl-5 py-2.5 pr-6 font-medium" aria-sort={nameSort === 'asc' ? 'ascending' : nameSort === 'desc' ? 'descending' : 'none'}>
                    <button type="button" className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${nameSort ? 'text-foreground' : ''}`} onClick={() => setSort(sort === 'title' ? 'titleDesc' : 'title')}>
                      Product {nameSort === 'asc' && <ArrowUp className="h-3 w-3" />}{nameSort === 'desc' && <ArrowDown className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 pr-6 font-medium text-right w-40" aria-sort={stockSort === 'asc' ? 'ascending' : stockSort === 'desc' ? 'descending' : 'none'}>
                    <button type="button" className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${stockSort ? 'text-foreground' : ''}`} onClick={() => setSort(sort === 'stockAsc' ? 'stockDesc' : 'stockAsc')}>
                      Stock {stockSort === 'asc' && <ArrowUp className="h-3 w-3" />}{stockSort === 'desc' && <ArrowDown className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 pr-6 font-medium text-right w-36" title="You're warned when stock reaches this number" aria-sort={alertSort === 'asc' ? 'ascending' : alertSort === 'desc' ? 'descending' : 'none'}>
                    <button type="button" className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${alertSort ? 'text-foreground' : ''}`} onClick={() => setSort(sort === 'alertAsc' ? 'alertDesc' : 'alertAsc')}>
                      Restock at {alertSort === 'asc' && <ArrowUp className="h-3 w-3" />}{alertSort === 'desc' && <ArrowDown className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 pr-5 w-28" />
                </tr>
              </thead>
              <tbody className={dim}>
                {firstLoad &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b h-14">
                      <td colSpan={4} className="px-5">
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-10 w-10 rounded-md shrink-0" />
                          <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/3" /><Skeleton className="h-3 w-1/6" /></div>
                          <Skeleton className="h-3.5 w-20" />
                        </div>
                      </td>
                    </tr>
                  ))}
                {products.map((p: any) => (
                  <tr key={p._id} onClick={() => openUpdateDialog(p)} className="border-b last:border-b-0 h-14 cursor-pointer hover:bg-secondary/40 transition-colors">
                    <td className="pl-5 py-2 pr-6">
                      <div className="flex items-center gap-3 min-w-0">
                        <Thumb p={p} />
                        <div className="min-w-0">
                          <p className="font-medium truncate max-w-[420px]">{p.title}</p>
                          <Sub p={p} />
                        </div>
                      </div>
                    </td>
                    <td className="py-2 pr-6 text-right">{stockLabel(p)}{splitLine(p)}</td>
                    <td className="py-2 pr-6 text-right tabular-nums text-muted-foreground">{p.lowStockThreshold ?? 10}</td>
                    <td className="py-2 pr-5 text-right">
                      <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); openUpdateDialog(p); }}>Update</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`md:hidden divide-y ${dim}`}>
            {firstLoad && Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-4"><Skeleton className="h-10 w-10 rounded-md shrink-0" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>
            ))}
            {products.map((p: any) => (
              <div key={p._id} className="flex items-center gap-3 px-4 py-3" onClick={() => openUpdateDialog(p)}>
                <Thumb p={p} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{p.title}</p>
                  <p className="text-xs mt-0.5">{stockLabel(p)}{splitLine(p)}</p>
                </div>
                <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); openUpdateDialog(p); }}>Update</Button>
              </div>
            ))}
          </div>

          {!firstLoad && !error && products.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <Package className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">
                {filtersActive ? 'No products match your filters' : filter === 'low' ? 'Nothing is running low' : filter === 'out' ? 'Nothing is out of stock' : 'No products yet'}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {filtersActive ? 'Clear the search or category to see more.' : filter === 'all' ? 'Add a product to start tracking stock.' : 'Nice — nothing needs restocking.'}
              </p>
              {filtersActive ? (
                <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setCategory('all'); setWarehouse('all'); }}>Clear filters</Button>
              ) : (
                filter === 'all' && <Button size="sm" className="mt-4" onClick={() => navigate('/products/add')}>Add a product</Button>
              )}
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-14 text-center">
              <p className="font-medium">Couldn't load your inventory</p>
              <p className="text-sm text-muted-foreground mt-1">{error}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={reload}>Try again</Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums min-h-5">{pagination && pagination.total > 0 ? `Showing ${from}–${to} of ${pagination.total}` : ''}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page <= 1 || fetching} onClick={() => goPage(Math.max(1, page - 1))}>Prev</Button>
            <span className="text-muted-foreground tabular-nums px-1">{pagination ? `${pagination.page} / ${Math.max(1, pagination.pages)}` : '– / –'}</span>
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page >= pagination.pages || fetching} onClick={() => goPage(page + 1)}>Next</Button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        title="Update Product Stock"
        footer={
          <div className="flex gap-2 w-full sm:justify-end">
            <Button variant="outline" onClick={() => setSelectedProduct(null)}>
              Cancel
            </Button>
            <Button onClick={handleUpdateStock} disabled={saving} className="min-w-[120px]">
              {saving ? 'Saving…' : 'Save Changes'}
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

            {warehouses.length > 0 ? (
              <div className="space-y-3">
                <p className="text-sm font-medium">Stock by warehouse</p>
                <WarehouseStock warehouses={warehouses} items={dlgItems(selectedProduct)} cells={dlgCells} onChange={setDlgCells} describe={selectedProduct.title} hideTotal />
                <p className="text-xs italic text-muted-foreground">
                  Total: {dlgItems(selectedProduct).reduce((sum, it) => sum + totalFor(it.key, warehouses, dlgCells), 0)} units (was {selectedProduct.stock})
                </p>
              </div>
            ) : selectedProduct.variants?.length ? (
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
