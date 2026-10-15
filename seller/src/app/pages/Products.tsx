import React from 'react';
import { useNavigate } from 'react-router';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  PackagePlus,
  PackageSearch,
  Plus,
  MoreHorizontal,
  FileText,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Modal } from '../components/Modal';
import { ProductsTable, type SortColumn } from '../components/ProductsTable';
import { fetchMyBrands, isListable } from '../store/slices/brandSlice';
import { downloadCsv } from '../utils/downloadCsv';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { productAPI } from '../services/endpoints';
import { CATEGORIES } from '../data/categories';
import { useDebounced, useModerationCounts, useProductPage } from '../hooks/useProductPage';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';

type Review = 'all' | 'approved' | 'pending' | 'rejected' | 'blocked';

const PAGE_SIZE = 20;

// Column header → [first click, second click]. Same sorts as the dropdown, so the two stay in sync.
const SORT_PAIRS: Record<SortColumn, [string, string]> = {
  name: ['title', 'titleDesc'],
  price: ['priceAsc', 'priceDesc'],
  stock: ['stockAsc', 'stockDesc'],
  status: ['statusAsc', 'statusDesc'],
};

const SORTS: Record<string, { label: string; sortBy: string; sortOrder: 'asc' | 'desc' }> = {
  newest: { label: 'Newest first', sortBy: 'createdAt', sortOrder: 'desc' },
  oldest: { label: 'Oldest first', sortBy: 'createdAt', sortOrder: 'asc' },
  stockAsc: { label: 'Stock: low to high', sortBy: 'stock', sortOrder: 'asc' },
  priceAsc: { label: 'Price: low to high', sortBy: 'price', sortOrder: 'asc' },
  priceDesc: { label: 'Price: high to low', sortBy: 'price', sortOrder: 'desc' },
  statusAsc: { label: 'Status A–Z', sortBy: 'status', sortOrder: 'asc' },
  statusDesc: { label: 'Status Z–A', sortBy: 'status', sortOrder: 'desc' },
  title: { label: 'Name A–Z', sortBy: 'title', sortOrder: 'asc' },
  titleDesc: { label: 'Name Z–A', sortBy: 'title', sortOrder: 'desc' },
  stockDesc: { label: 'Stock: high to low', sortBy: 'stock', sortOrder: 'desc' },
};

const EMPTY_COPY: Record<Review, { title: string; body: string }> = {
  all: { title: 'No products yet', body: 'Add your first product — it goes live once our team approves it.' },
  approved: { title: 'Nothing live yet', body: 'Approved products appear here and become visible to customers.' },
  pending: { title: 'Nothing awaiting approval', body: 'New and resubmitted products wait here for admin review.' },
  rejected: { title: 'No rejected products', body: 'If a product needs changes you’ll see it here with the reason.' },
  blocked: { title: 'No blocked products', body: 'Great — none of your products have been taken down.' },
};

export function Products() {
  const navigate = useNavigate();

  const [review, setReview] = React.useState<Review>('all');
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const [sort, setSort] = React.useState('newest');
  // Page is stored with the filters it belongs to, so changing a filter reads as
  // page 1 instantly (no extra fetch with new filter + old page, which flashes).
  const [pageState, setPageState] = React.useState({ key: '', page: 1 });

  const debouncedSearch = useDebounced(search);
  const filterKey = [review, debouncedSearch, category, sort].join('|');
  const page = pageState.key === filterKey ? pageState.page : 1;
  const goPage = (next: number) => setPageState({ key: filterKey, page: next });

  const { counts, reload: reloadCounts } = useModerationCounts();

  const params = React.useMemo(
    () => ({
      isActive: 'all',
      status: review === 'all' ? undefined : review,
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
      category: category === 'all' ? undefined : category,
      sortBy: SORTS[sort].sortBy,
      sortOrder: SORTS[sort].sortOrder,
    }),
    [review, page, debouncedSearch, category, sort]
  );
  const { data, fetching, error, reload } = useProductPage(params);

  const products = data?.products ?? [];
  const pagination = data?.pagination;
  const firstLoad = !data && fetching;
  const refreshing = !!data && fetching;
  const refreshAll = () => {
    reload();
    reloadCounts();
  };

  // ---- sorting from the column headers --------------------------------------
  const sortState = (col: SortColumn): 'asc' | 'desc' | null =>
    sort === SORT_PAIRS[col][0] ? 'asc' : sort === SORT_PAIRS[col][1] ? 'desc' : null;
  // asc → desc → back to the default (newest first)
  const toggleSort = (col: SortColumn) =>
    setSort(sort === SORT_PAIRS[col][0] ? SORT_PAIRS[col][1] : sort === SORT_PAIRS[col][1] ? 'newest' : SORT_PAIRS[col][0]);


  // ---- bulk import --------------------------------------------------------
  const dispatch = useDispatch<AppDispatch>();
  const { brands, loaded: brandsLoaded } = useSelector((state: RootState) => state.sellerBrand);
  React.useEffect(() => { if (!brandsLoaded) dispatch(fetchMyBrands()); }, [dispatch, brandsLoaded]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<{ totalRows: number; successful: number; failed: number; errors: { row: number; errors: string[] }[] } | null>(null);

  const [exporting, setExporting] = React.useState(false);
  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadCsv(
        '/products/export',
        { status: review === 'all' ? undefined : review, search: debouncedSearch || undefined, category: category === 'all' ? undefined : category },
        'products.csv'
      );
      toast.success('Export downloaded');
    } catch {
      toast.error('Export failed — please try again');
    } finally {
      setExporting(false);
    }
  };

  // The Brand column names which of the seller's verified brands a row is listed under
  const exampleBrand = (brands.find(isListable) || brands[0])?.name || 'Your brand name';
  const downloadTemplate = () => {
    const headers = ['Title', 'Short Description', 'Long Description', 'Category', 'Subcategory', 'SKU', 'Price', 'Compare At Price', 'Cost', 'Stock', 'Weight', 'Weight Unit', 'Meta Title', 'Meta Description', 'URL Slug', 'Dispatch Days', 'Return Window Days', 'Brand'];
    const example = ['Sample product', 'One-line summary', 'Full description', 'Automotive, Car & Accessories', '', 'SAMPLE-001', '499', '599', '250', '20', '0.5', 'kg', '', '', '', '2', '7', exampleBrand];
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
      if (res.data.data.successful) refreshAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  // ---- row actions --------------------------------------------------------
  const [productToDelete, setProductToDelete] = React.useState<any | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    try {
      await productAPI.delete(productToDelete._id);
      toast.success('Product deleted');
      setProductToDelete(null);
      refreshAll();
    } catch {
      toast.error('Failed to delete product');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleActive = async (p: any) => {
    try {
      await productAPI.update(p._id, { isActive: !p.isActive });
      toast.success(p.isActive ? 'Product paused — hidden from customers' : 'Product resumed');
      reload();
    } catch {
      toast.error('Failed to update product');
    }
  };

  // ---- derived UI ---------------------------------------------------------
  const attention = (counts?.rejected ?? 0) + (counts?.blocked ?? 0);
  const TABS: { key: Review; label: string; count?: number }[] = [
    { key: 'all', label: 'All', count: counts?.total },
    { key: 'approved', label: 'Live', count: counts?.approved },
    { key: 'pending', label: 'Awaiting approval', count: counts?.pending },
    { key: 'rejected', label: 'Rejected', count: counts?.rejected },
    { key: 'blocked', label: 'Blocked', count: counts?.blocked },
  ];
  const filtersActive = !!search || category !== 'all';
  const from = pagination && pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const to = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Products</h1>
          <p className="text-muted-foreground text-sm">
            Add and manage your catalogue. New products go live after admin approval.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImport} data-testid="import-file" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={importing || exporting}>
                <MoreHorizontal className="h-4 w-4 mr-2" />
                {importing ? 'Importing…' : exporting ? 'Preparing…' : 'More'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={handleExport}>
                <Download className="mr-2 h-4 w-4" />
                Export products (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" />
                Import from CSV / Excel
              </DropdownMenuItem>
              <DropdownMenuItem onClick={downloadTemplate}>
                <FileText className="mr-2 h-4 w-4" />
                Download import template
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => navigate('/products/add')} className="shadow-sm">
            <Plus className="h-4 w-4 mr-2" />
            Add Product
          </Button>
        </div>
      </div>

      {importResult && (
        <div className="rounded-xl border bg-card p-4 shadow-sm" role="status">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-medium">
              Imported {importResult.successful} of {importResult.totalRows} rows
              {importResult.failed > 0 && <span className="text-[var(--destructive)]"> — {importResult.failed} skipped</span>}
              {importResult.successful > 0 && <span className="text-muted-foreground font-normal"> · imported products are awaiting admin approval</span>}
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

      {/* Attention banner — the single most useful thing a seller can act on */}
      {attention > 0 && review !== 'rejected' && review !== 'blocked' && (
        <button
          type="button"
          onClick={() => setReview(counts && counts.rejected > 0 ? 'rejected' : 'blocked')}
          className="w-full flex items-center gap-3 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning)]/5 px-4 py-3 text-left text-sm hover:bg-[var(--warning)]/10 transition-colors"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
          <span>
            <strong>{attention} product{attention > 1 ? 's need' : ' needs'} your attention.</strong>{' '}
            <span className="text-muted-foreground">See why they were rejected or blocked.</span>
          </span>
        </button>
      )}

      <div className="rounded-xl border bg-card">
        {/* Review-state tabs with live counts */}
        <div className="flex gap-1 overflow-x-auto px-3 pt-3 border-b no-scrollbar" role="tablist">
          {TABS.map((t) => {
            const active = review === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setReview(t.key)}
                className={`relative shrink-0 px-3 pb-3 pt-1 text-sm font-medium transition-colors ${
                  active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {t.label}
                  <span
                    className={`inline-flex min-w-[1.5rem] justify-center rounded-full px-1.5 text-xs tabular-nums ${
                      t.key === 'pending' && (t.count ?? 0) > 0
                        ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                        : (t.key === 'rejected' || t.key === 'blocked') && (t.count ?? 0) > 0
                        ? 'bg-[var(--destructive)]/10 text-[var(--destructive)]'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    {t.count ?? '–'}
                  </span>
                </span>
                <span className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[var(--accent)] transition-opacity ${active ? 'opacity-100' : 'opacity-0'}`} />
              </button>
            );
          })}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, SKU or description…"
              className="pl-9 pr-9 h-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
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

        {/* List: previous rows stay in place while refetching (dimmed, never replaced by a spinner) */}
        <div className="relative">
          <div className={`absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-200 ${refreshing ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
            <div className="h-full w-1/3 bg-[var(--accent)] animate-[slide_1.1s_ease-in-out_infinite]" />
          </div>

          <ProductsTable
            showBrand={brands.length > 1}
            products={products}
            firstLoad={firstLoad}
            refreshing={refreshing}
            sortState={sortState}
            onSort={toggleSort}
            showStatus={review === 'all'}
            onEdit={(p) => navigate(`/products/edit/${p._id}`)}
            onOpenReturns={() => navigate('/refunds')}
            onToggleActive={handleToggleActive}
            onDelete={setProductToDelete}
          />

          {!firstLoad && !error && products.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              {review === 'all' && !filtersActive ? <PackagePlus className="h-10 w-10 text-muted-foreground/50 mb-3" /> : review === 'pending' && !filtersActive ? <Clock className="h-10 w-10 text-muted-foreground/50 mb-3" /> : review === 'approved' && !filtersActive ? <CheckCircle2 className="h-10 w-10 text-muted-foreground/50 mb-3" /> : <PackageSearch className="h-10 w-10 text-muted-foreground/50 mb-3" />}
              <p className="font-medium">{filtersActive ? 'No products match your filters' : EMPTY_COPY[review].title}</p>
              <p className="text-sm text-muted-foreground mt-1">{filtersActive ? 'Clear the search or category to see more.' : EMPTY_COPY[review].body}</p>
              {filtersActive ? (
                <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setCategory('all'); }}>Clear filters</Button>
              ) : (
                review === 'all' && (
                  <Button size="sm" className="mt-4" onClick={() => navigate('/products/add')}>
                    <Plus className="h-4 w-4 mr-2" />Add your first product
                  </Button>
                )
              )}
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-16 text-center">
              <p className="font-medium">Couldn’t load your products</p>
              <p className="text-sm text-muted-foreground mt-1">{error}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={refreshAll}>Try again</Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums min-h-5">
            {pagination && pagination.total > 0 ? `Showing ${from}–${to} of ${pagination.total}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page <= 1 || fetching} onClick={() => goPage(Math.max(1, page - 1))}>
              <ChevronLeft className="h-4 w-4" />Prev
            </Button>
            <span className="text-muted-foreground tabular-nums px-1">
              {pagination ? `${pagination.page} / ${Math.max(1, pagination.pages)}` : '– / –'}
            </span>
            <Button variant="outline" size="sm" disabled={!pagination || pagination.page >= pagination.pages || fetching} onClick={() => goPage(page + 1)}>
              Next<ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        title="Delete product?"
        footer={
          <>
            <Button variant="outline" onClick={() => setProductToDelete(null)} disabled={isDeleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? 'Deleting…' : 'Delete product'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-center py-2">
          <div className="h-14 w-14 bg-[var(--destructive)]/10 text-[var(--destructive)] rounded-full flex items-center justify-center mx-auto">
            <Trash2 className="h-7 w-7" />
          </div>
          <p className="font-semibold text-foreground">{productToDelete?.title}</p>
          <p className="text-sm text-muted-foreground">This can’t be undone. The product will be removed from your store for good{productToDelete?.brand?.name ? ` (${productToDelete.brand.name})` : ''}.</p>
        </div>
      </Modal>
    </div>
  );
}
