import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProducts, fetchCategories, fetchBrands } from '../store/productsSlice';
import { ProductCard } from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Skeletons';
import { AlertTriangle, SlidersHorizontal, X, Search, RotateCcw, ChevronRight, ChevronDown, Home } from 'lucide-react';
import { productsAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { CATEGORIES } from '../data/categories';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '../components/ui/sheet';

const DEFAULT_MAX = 2000000;
const VISIBLE_OPTIONS = 8;

export const ProductListingPage = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, brands, loading, loadingMore, pagination, error } = useSelector((state: RootState) => state.products);
  // `loading` is false on the very first render, before the fetch effect has run —
  // without this the page flashes "No products match" before the skeleton.
  const [hasFetched, setHasFetched] = useState(false);
  const categories = CATEGORIES;
  const [showFilters, setShowFilters] = useState(false);
  const [facets, setFacets] = useState<{ categories: { category: string; count: number }[]; brands: { brand: string; count: number }[] }>({ categories: [], brands: [] });
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [showAllBrands, setShowAllBrands] = useState(false);
  const isInitialMount = useRef(true);

  // Local filter states for UX, synced with API
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'All');
  const [selectedSubcategory, setSelectedSubcategory] = useState(searchParams.get('subcategory') || 'All');
  const [selectedBrand, setSelectedBrand] = useState(searchParams.get('brand') || 'All');
  const [priceRange, setPriceRange] = useState([
    parseInt(searchParams.get('minPrice') || '0'),
    parseInt(searchParams.get('maxPrice') || '2000000')
  ]);
  const [sortBy, setSortBy] = useState(searchParams.get('sortBy') || 'newest');
  const [isFeatured, setIsFeatured] = useState(searchParams.get('featured') === 'true');
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');

  const [availableSubcategories, setAvailableSubcategories] = useState([]);
  // Price inputs are edited freely and only applied on blur/Enter, so typing
  // doesn't refetch on every keystroke
  const [minDraft, setMinDraft] = useState(searchParams.get('minPrice') || '');
  const [maxDraft, setMaxDraft] = useState(searchParams.get('maxPrice') || '');

  // Keep local searchTerm in sync when the URL's ?search= changes from
  // OUTSIDE this page — e.g. a fresh search from the Navbar, which is this
  // app's one search entry point now that this page no longer has its own
  // separate search box. Without this, the "sync state TO url" effect below
  // (which only ever pushes FROM local state) would silently overwrite an
  // external URL change right back to whatever searchTerm already was.
  useEffect(() => {
    const urlSearch = searchParams.get('search') || '';
    setSearchTerm((prev) => (prev === urlSearch ? prev : urlSearch));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.get('search')]);

  // Fetch meta-data on mount
  useEffect(() => {
    dispatch(fetchBrands());
  }, [dispatch]);

  // Update available subcategories when category changes
  useEffect(() => {
    if (selectedCategory === 'All') {
      setAvailableSubcategories([]);
      setSelectedSubcategory('All');
    } else {
      const catObj = categories.find(c => c.category === selectedCategory);
      if (catObj) {
        setAvailableSubcategories(catObj.subcategories || []);
      } else {
        setAvailableSubcategories([]);
      }
    }
  }, [selectedCategory, categories]);

  // Sync state to URL
  useEffect(() => {
    if (isInitialMount.current) {
        isInitialMount.current = false;
        return;
    }

    const params: Record<string, string> = {};
    if (selectedCategory !== 'All') params.category = selectedCategory;
    if (selectedSubcategory !== 'All') params.subcategory = selectedSubcategory;
    if (selectedBrand !== 'All') params.brand = selectedBrand;
    if (priceRange[0] > 0) params.minPrice = priceRange[0].toString();
    if (priceRange[1] < 2000000) params.maxPrice = priceRange[1].toString();
    if (sortBy !== 'newest') params.sortBy = sortBy;
    if (isFeatured) params.featured = 'true';
    if (searchTerm) params.search = searchTerm;

    setSearchParams(params, { replace: true });
  }, [selectedCategory, selectedSubcategory, selectedBrand, priceRange, sortBy, isFeatured, searchTerm, setSearchParams]);

  // The dropdown's values are user-facing labels ('newest', 'price-low', ...),
  // kept as-is in local state/the URL for readability and shareable links.
  // The backend only recognizes real schema fields for sortBy (createdAt,
  // price, rating, ...), so translate here rather than passing the label
  // straight through — otherwise everything but 'newest' silently no-ops.
  const SORT_MAP: Record<string, { sortBy: string; sortOrder: 'asc' | 'desc' }> = {
    newest: { sortBy: 'createdAt', sortOrder: 'desc' },
    'price-low': { sortBy: 'price', sortOrder: 'asc' },
    'price-high': { sortBy: 'price', sortOrder: 'desc' },
    rating: { sortBy: 'rating', sortOrder: 'desc' },
  };

  const buildParams = useCallback(
    (page: number) => ({
      search: searchTerm || undefined,
      category: selectedCategory === 'All' ? undefined : selectedCategory,
      subcategory: selectedSubcategory === 'All' ? undefined : selectedSubcategory,
      brand: selectedBrand === 'All' ? undefined : selectedBrand,
      minPrice: priceRange[0],
      maxPrice: priceRange[1],
      isFeatured: isFeatured || undefined,
      ...(SORT_MAP[sortBy] || SORT_MAP.newest),
      page,
    }),
    [searchTerm, selectedCategory, selectedSubcategory, selectedBrand, priceRange, sortBy, isFeatured]
  );

  // Any filter/sort/search change starts over at page 1 and replaces the grid.
  useEffect(() => {
    dispatch(fetchProducts(buildParams(1))).finally(() => setHasFetched(true));
  }, [dispatch, buildParams]);

  // Filter-sidebar counts follow search/price/featured (and the other dimension)
  useEffect(() => {
    productsAPI
      .getFacets({
        search: searchTerm || undefined,
        category: selectedCategory === 'All' ? undefined : selectedCategory,
        brand: selectedBrand === 'All' ? undefined : selectedBrand,
        minPrice: priceRange[0] > 0 ? priceRange[0] : undefined,
        maxPrice: priceRange[1] < DEFAULT_MAX ? priceRange[1] : undefined,
        isFeatured: isFeatured || undefined,
      })
      .then((res: any) => setFacets(res.data?.data || { categories: [], brands: [] }))
      .catch(() => setFacets({ categories: [], brands: [] }));
  }, [searchTerm, selectedCategory, selectedBrand, priceRange, isFeatured]);

  const applyPrice = () => {
    const min = Math.max(0, parseInt(minDraft || '0') || 0);
    const max = maxDraft ? parseInt(maxDraft) || DEFAULT_MAX : DEFAULT_MAX;
    setPriceRange([min, Math.max(min, max)]);
  };

  const handleLoadMore = () => {
    dispatch(fetchProducts({ ...buildParams(pagination.page + 1), append: true }));
  };

  const clearFilters = () => {
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setSelectedBrand('All');
    setPriceRange([0, DEFAULT_MAX]);
    setMinDraft('');
    setMaxDraft('');
    setSortBy('newest');
    setIsFeatured(false);
    setSearchTerm('');
    setSearchParams({});
  };

  const facetCount = (name: string) => facets.categories.find((c) => c.category === name)?.count;
  const brandCount = (id: string) => facets.brands.find((b) => b.brand === id)?.count;
  const categoryOptions = categories
    .map((c) => ({ name: c.category, count: facetCount(c.category) }))
    // Once counts have loaded, only offer categories that actually have products
    .filter((c) => facets.categories.length === 0 || c.count || c.name === selectedCategory);
  const brandOptions = brands
    .map((b: any) => ({ id: b._id, name: b.name, count: brandCount(b._id) }))
    .filter((b: any) => facets.brands.length === 0 || b.count || b.id === selectedBrand);
  const selectedBrandName = brands.find((b: any) => b._id === selectedBrand)?.name;
  const priceActive = priceRange[0] > 0 || priceRange[1] < DEFAULT_MAX;
  const total = pagination.total ?? products.length;

  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  if (searchTerm) chips.push({ key: 'search', label: `"${searchTerm}"`, onRemove: () => setSearchTerm('') });
  if (selectedCategory !== 'All') chips.push({ key: 'category', label: selectedCategory, onRemove: () => setSelectedCategory('All') });
  if (selectedSubcategory !== 'All') chips.push({ key: 'sub', label: selectedSubcategory, onRemove: () => setSelectedSubcategory('All') });
  if (selectedBrand !== 'All') chips.push({ key: 'brand', label: selectedBrandName || 'Brand', onRemove: () => setSelectedBrand('All') });
  if (priceActive)
    chips.push({
      key: 'price',
      label: priceRange[1] < DEFAULT_MAX ? `₹${priceRange[0].toLocaleString()} – ₹${priceRange[1].toLocaleString()}` : `Over ₹${priceRange[0].toLocaleString()}`,
      onRemove: () => { setPriceRange([0, DEFAULT_MAX]); setMinDraft(''); setMaxDraft(''); },
    });
  if (isFeatured) chips.push({ key: 'featured', label: 'Featured', onRemove: () => setIsFeatured(false) });

  // Single-select lists: a radio mark for categories, a checkbox mark for brands
  // (a brand can be toggled off), so what's applied is obvious at a glance.
  const optionRow = (
    kind: 'radio' | 'check',
    selected: boolean,
    label: string,
    count: number | undefined,
    onClick: () => void,
  ) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="group/opt flex w-full items-start gap-3 rounded-md px-1 py-1.5 text-left text-[13px] transition-colors hover:bg-[var(--secondary)] min-h-[36px]"
    >
      <span
        aria-hidden="true"
        className={`mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center border transition-colors ${kind === 'radio' ? 'rounded-full' : 'rounded'} ${
          selected ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border)] bg-white group-hover/opt:border-[var(--foreground)]/40'
        }`}
      >
        {selected && (kind === 'radio'
          ? <span className="h-1.5 w-1.5 rounded-full bg-white" />
          : <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2.5 6.5l2.5 2.5 4.5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
      </span>
      <span className={`line-clamp-2 flex-1 leading-snug ${selected ? 'font-semibold text-[var(--foreground)]' : 'text-[var(--foreground)]/85'}`}>{label}</span>
      {count !== undefined && <span className="shrink-0 pt-px text-xs tabular-nums text-[var(--muted-foreground)]">{count}</span>}
    </button>
  );

  const filterSection = (title: string, children: ReactNode) => (
    <details open className="group/sec border-b border-[var(--border)] py-4 first:pt-0 last:border-b-0 last:pb-0">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--foreground)] [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)] transition-transform group-open/sec:rotate-180" />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );

  const showMore = (open: boolean, toggle: () => void, n: number) => (
    <button type="button" onClick={toggle} className="mt-1 flex items-center gap-1 px-1 py-1 text-xs font-semibold text-[var(--accent)]">
      {open ? 'Show fewer' : `Show all ${n}`}
      <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );

  const priceInput = (label: string, placeholder: string, value: string, set: (v: string) => void) => (
    <div className="relative min-w-0 flex-1">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">₹</span>
      <input
        type="number" inputMode="numeric" min={0} placeholder={placeholder} aria-label={label}
        value={value} onChange={(e) => set(e.target.value)} onBlur={applyPrice}
        className="h-10 w-full rounded-lg border border-[var(--border)] bg-white pl-7 pr-2 text-sm focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
      />
    </div>
  );

  const filterPanel = (
    <div>
      {filterSection('Category', (
        <>
          <div className="space-y-0.5">
            {optionRow('radio', selectedCategory === 'All', 'All categories', undefined, () => setSelectedCategory('All'))}
            {(showAllCategories ? categoryOptions : categoryOptions.slice(0, VISIBLE_OPTIONS)).map((c) =>
              optionRow('radio', selectedCategory === c.name, c.name, c.count, () => setSelectedCategory(c.name)),
            )}
          </div>
          {categoryOptions.length > VISIBLE_OPTIONS && showMore(showAllCategories, () => setShowAllCategories(!showAllCategories), categoryOptions.length)}
        </>
      ))}

      {brandOptions.length > 0 && filterSection('Brand', (
        <>
          <div className="space-y-0.5">
            {(showAllBrands ? brandOptions : brandOptions.slice(0, VISIBLE_OPTIONS)).map((b: any) =>
              optionRow('check', selectedBrand === b.id, b.name, b.count, () => setSelectedBrand(selectedBrand === b.id ? 'All' : b.id)),
            )}
          </div>
          {brandOptions.length > VISIBLE_OPTIONS && showMore(showAllBrands, () => setShowAllBrands(!showAllBrands), brandOptions.length)}
        </>
      ))}

      {filterSection('Price', (
        <form onSubmit={(e) => { e.preventDefault(); applyPrice(); }} className="space-y-3">
          <div className="flex items-center gap-2">
            {priceInput('Minimum price', 'Min', minDraft, setMinDraft)}
            <span className="text-[var(--muted-foreground)]">–</span>
            {priceInput('Maximum price', 'Max', maxDraft, setMaxDraft)}
          </div>
          <Button type="submit" variant="outline" size="sm" className="h-9 w-full rounded-lg text-sm">Apply</Button>
        </form>
      ))}

      {filterSection('More', (
        <div className="space-y-0.5">
          {optionRow('check', isFeatured, 'Featured products only', undefined, () => setIsFeatured(!isFeatured))}
        </div>
      ))}
    </div>
  );

  const sortSelect = (
    <Select value={sortBy} onValueChange={setSortBy}>
      <SelectTrigger aria-label="Sort products" className="h-10 w-[190px] rounded-lg border-[var(--border)] bg-white text-sm shadow-none">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="newest">Newest</SelectItem>
        <SelectItem value="price-low">Price: Low to High</SelectItem>
        <SelectItem value="price-high">Price: High to Low</SelectItem>
        <SelectItem value="rating">Highest rated</SelectItem>
      </SelectContent>
    </Select>
  );

  const gridClass = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6';

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
          <Link to="/" className="flex items-center gap-1 hover:text-[var(--foreground)] transition-colors">
            <Home className="h-3.5 w-3.5" /> Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--border)]" />
          <Link to="/products" className="hover:text-[var(--foreground)] transition-colors">Products</Link>
          {selectedCategory !== 'All' && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--border)]" />
              <span className="text-[var(--foreground)]">{selectedCategory}</span>
            </>
          )}
        </nav>

        <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-3xl tracking-tight text-[var(--foreground)] md:text-4xl">
            {searchTerm ? <>Results for <span className="text-[var(--accent)]">"{searchTerm}"</span></> : selectedCategory !== 'All' ? selectedCategory : 'All products'}
          </h1>
          {!loading && <span className="text-sm text-[var(--muted-foreground)]">{total} {total === 1 ? 'product' : 'products'}</span>}
          <div className="ml-auto hidden lg:block">{sortSelect}</div>
        </div>

        {selectedCategory !== 'All' && availableSubcategories.length > 0 && (
          <div className="custom-scrollbar -mx-1 mb-4 flex items-center gap-2 overflow-x-auto px-1 pb-2">
            {['All', ...availableSubcategories].map((sub: string) => {
              const active = selectedSubcategory === sub;
              return (
                <button
                  key={sub}
                  onClick={() => setSelectedSubcategory(sub)}
                  aria-pressed={active}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm transition-colors ${
                    active ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[var(--foreground)]/40'
                  }`}
                >
                  {sub === 'All' ? `All ${selectedCategory}` : sub}
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar: mobile gets a sticky Filter / Sort bar, desktop a sort row */}
        <div className="sticky top-16 z-20 -mx-4 mb-4 flex items-center gap-2 border-b border-[var(--border)] bg-[var(--background)]/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
          <Button variant="outline" onClick={() => setShowFilters(true)} className="h-10 flex-1 justify-center gap-2 rounded-lg lg:hidden">
            <SlidersHorizontal className="h-4 w-4" />
            Filters{chips.length > 0 && <span className="rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-semibold text-white">{chips.length}</span>}
          </Button>
          <div className="lg:hidden">{sortSelect}</div>
        </div>

        {chips.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Applied filters">
            {chips.map((c) => (
              <button
                key={c.key}
                onClick={c.onRemove}
                aria-label={`Remove filter ${c.label}`}
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white py-1.5 pl-3 pr-2 text-sm hover:border-[var(--foreground)]/40"
              >
                <span className="max-w-[200px] truncate">{c.label}</span>
                <X className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              </button>
            ))}
            <button onClick={clearFilters} className="px-2 py-1.5 text-sm font-semibold text-[var(--accent)] lg:hidden">Clear all</button>
          </div>
        )}

        <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden lg:block">
            <div className="custom-scrollbar sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-xl border border-[var(--border)] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--foreground)]">Filters</h2>
                {chips.length > 0 && (
                  <button onClick={clearFilters} className="text-xs font-semibold text-[var(--accent)] hover:underline">Clear all</button>
                )}
              </div>
              {filterPanel}
            </div>
          </aside>

          <div>
            {(loading || !hasFetched) && products.length === 0 ? (
              <ProductGridSkeleton count={8} className={gridClass} />
            ) : error && products.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--destructive)]/30 p-16 text-center" role="alert">
                <AlertTriangle className="mx-auto mb-6 h-10 w-10 text-[var(--destructive)]" />
                <h3 className="mb-3 text-2xl font-bold text-[var(--foreground)]">We couldn't load products</h3>
                <p className="mx-auto mb-8 max-w-sm text-[var(--muted-foreground)]">{String(error)}. This isn't a problem with your search — please try again.</p>
                <Button onClick={() => dispatch(fetchProducts(buildParams(1)))} variant="outline" className="h-12 rounded-lg px-8 font-bold">
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Try again
                </Button>
              </div>
            ) : products.length > 0 ? (
              // On a refetch the current products stay put (dimmed) instead of being swapped for skeletons
              <div className={`${gridClass} transition-opacity duration-200 ${loading && !loadingMore ? 'opacity-60' : 'opacity-100'}`} aria-busy={loading}>
                {products.map((product) => (
                  <ProductCard key={product._id || product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--border)] px-6 py-16 text-center">
                <Search className="mx-auto mb-4 h-8 w-8 text-[var(--muted-foreground)]" />
                <h3 className="mb-2 text-xl font-semibold text-[var(--foreground)]">No products match</h3>
                <p className="mx-auto mb-6 max-w-sm text-sm text-[var(--muted-foreground)]">
                  {chips.length > 0 ? 'Try removing a filter — use the chips above, or clear them all.' : 'There are no products to show right now.'}
                </p>
                {chips.length > 0 && (
                  <Button onClick={clearFilters} variant="outline" className="h-11 rounded-lg px-6 font-semibold">
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Clear all filters
                  </Button>
                )}
              </div>
            )}

            {!loading && products.length > 0 && (
              <div className="mt-12 flex flex-col items-center gap-3">
                <p className="text-sm text-[var(--muted-foreground)]">Showing {products.length} of {total}</p>
                {pagination.page < pagination.totalPages && (
                  <Button onClick={handleLoadMore} disabled={loadingMore} variant="outline" className="h-11 rounded-lg px-10 font-semibold">
                    {loadingMore ? 'Loading…' : 'Load more'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet open={showFilters} onOpenChange={setShowFilters}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-2">{filterPanel}</div>
          <SheetFooter className="flex-row gap-2 border-t border-[var(--border)] bg-[var(--background)] p-4">
            <Button variant="outline" className="h-11 flex-1" onClick={clearFilters}>Clear all</Button>
            <Button className="h-11 flex-[2]" onClick={() => setShowFilters(false)}>
              Show {total} {total === 1 ? 'product' : 'products'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
};
