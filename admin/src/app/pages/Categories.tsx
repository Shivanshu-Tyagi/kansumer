import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { AlertTriangle, ChevronDown, ChevronRight, Layers, PackageOpen, Package, Search, X } from 'lucide-react';
import { RootState, AppDispatch } from '../store';
import { fetchCategories } from '../store/slices/categorySlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { StatTiles } from '../components/StatTiles';

export function Categories() {
  const dispatch = useDispatch<AppDispatch>();
  const { categories, loading, error } = useSelector((state: RootState) => state.category);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [emptyOnly, setEmptyOnly] = useState(false);

  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  const loaded = categories.length > 0 || (!loading && !error);
  const totalProducts = categories.reduce((n: number, c: any) => n + (c.productCount || 0), 0);
  const emptyCount = categories.filter((c: any) => !c.productCount).length;
  const term = search.trim().toLowerCase();
  const rows = categories.filter(
    (c: any) =>
      (!emptyOnly || !c.productCount) &&
      (!term || c.category.toLowerCase().includes(term) || c.subcategories.some((s: any) => s.name.toLowerCase().includes(term)))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
        <p className="text-sm text-muted-foreground mt-1">
          The marketplace's categories and how many products sit in each. The list is defined in code (it drives the storefront filters and the seller product form), so it can't be edited here.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <StatTiles
        tiles={[
          { label: 'Categories', value: loaded ? categories.length : undefined, hint: 'In the taxonomy', icon: Layers, tone: 'neutral', onClick: () => setEmptyOnly(false), active: !emptyOnly },
          { label: 'Products listed', value: loaded ? totalProducts : undefined, hint: 'Across all categories', icon: Package, tone: 'info' },
          { label: 'Empty categories', value: loaded ? emptyCount : undefined, hint: 'No products yet', icon: PackageOpen, tone: 'neutral', onClick: () => setEmptyOnly(!emptyOnly), active: emptyOnly },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4 border-b">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search categories or subcategories…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
        </div>

        <div className="divide-y">
          {loading && categories.length === 0 && Array.from({ length: 5 }).map((_, i) => <div key={i} className="px-5 py-4"><Skeleton className="h-4 w-1/3" /></div>)}
          {rows.map((category: any) => {
            const open = expanded === category.category || (!!term && category.subcategories.some((s: any) => s.name.toLowerCase().includes(term)));
            return (
              <div key={category.category}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setExpanded(expanded === category.category ? null : category.category)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-muted/40 transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {open ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0">
                      <span className="block font-medium truncate">{category.category}</span>
                      <span className="block text-xs text-muted-foreground">{category.subcategories.length} subcategories</span>
                    </span>
                  </span>
                  <span className={`text-sm tabular-nums shrink-0 ${category.productCount ? '' : 'text-muted-foreground'}`}>
                    {category.productCount} product{category.productCount === 1 ? '' : 's'}
                  </span>
                </button>
                {open && (
                  <ul className="bg-muted/30 px-5 sm:pl-12 py-2 divide-y divide-border/60">
                    {category.subcategories.map((sub: any) => (
                      <li key={sub.name} className="flex items-center justify-between gap-4 py-2 text-sm">
                        <span className={term && sub.name.toLowerCase().includes(term) ? 'font-medium' : 'text-muted-foreground'}>{sub.name}</span>
                        <span className="tabular-nums text-muted-foreground">{sub.productCount}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {!loading && !error && rows.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center py-14 px-4">
            <Layers className="h-9 w-9 text-muted-foreground/50 mb-3" />
            <p className="font-medium">{term || emptyOnly ? 'No categories match' : 'No categories found'}</p>
            {(term || emptyOnly) && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setEmptyOnly(false); }}>Show all categories</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
