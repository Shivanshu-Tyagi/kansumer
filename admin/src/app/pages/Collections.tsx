import { SortHead, useSort } from '../components/SortHeader';
import { useState, useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchCollections, createCollectionThunk, updateCollectionThunk, deleteCollectionThunk, reorderCollectionsThunk, Collection, CollectionEntityType, CollectionType } from '../store/slices/collectionSlice';
import { productAPI, brandAPI } from '../services/api';
import { Plus, Trash2, LayoutGrid, ArrowUp, ArrowDown, X, Search } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Checkbox } from '../components/ui/checkbox';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '../components/ui/command';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { Skeleton } from '../components/ui/skeleton';
import { useScreenStats } from '../hooks/useScreenStats';
import { LayoutGrid as StatLayoutGrid, Eye as StatEye, EyeOff as StatEyeOff, Wand2 as StatWand2 } from 'lucide-react';

interface PickerEntity {
  _id: string;
  name?: string;
  title?: string;
}

/** Search-and-select picker for a manual collection's members. Products are
 * searched server-side (the catalog can be large); brands are fetched once
 * and filtered client-side by cmdk (the verified-brand directory is small
 * enough that this doesn't need its own debounced search). */
function EntityPicker({
  entityType,
  selectedIds,
  onChange,
}: {
  entityType: CollectionEntityType;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<PickerEntity[]>([]);
  const [selectedEntities, setSelectedEntities] = useState<Record<string, PickerEntity>>({});
  const [loading, setLoading] = useState(false);

  const loadResults = useCallback(async (query: string) => {
    setLoading(true);
    try {
      if (entityType === 'product') {
        const res = await productAPI.getAll({ search: query || undefined, limit: 10 });
        setResults(res.data.products || []);
      } else {
        const res = await brandAPI.getAll();
        const all: PickerEntity[] = res.data.data || [];
        setResults(query ? all.filter((b) => b.name?.toLowerCase().includes(query.toLowerCase())) : all);
      }
    } finally {
      setLoading(false);
    }
  }, [entityType]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => loadResults(search), 250);
    return () => clearTimeout(timer);
  }, [open, search, loadResults]);

  // Keep the selected-entity name cache filled in whenever a search result
  // happens to include one we already picked, so chips can show real names
  // instead of raw ids after a page refresh loses the in-memory cache.
  useEffect(() => {
    setSelectedEntities((prev) => {
      const next = { ...prev };
      results.forEach((r) => {
        if (selectedIds.includes(r._id)) next[r._id] = r;
      });
      return next;
    });
  }, [results, selectedIds]);

  const toggle = (entity: PickerEntity) => {
    if (selectedIds.includes(entity._id)) {
      onChange(selectedIds.filter((id) => id !== entity._id));
    } else {
      setSelectedEntities((prev) => ({ ...prev, [entity._id]: entity }));
      onChange([...selectedIds, entity._id]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {selectedIds.map((id) => (
          <Badge key={id} variant="secondary" className="gap-1 pr-1">
            {selectedEntities[id]?.name || selectedEntities[id]?.title || id}
            <button
              type="button"
              onClick={() => onChange(selectedIds.filter((x) => x !== id))}
              className="hover:bg-gray-300 rounded-full p-0.5"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="w-full justify-start gap-2 text-gray-500">
            <Search className="h-4 w-4" />
            {entityType === 'product' ? 'Search products to add' : 'Search brands to add'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[400px] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Type to search..." value={search} onValueChange={setSearch} />
            <CommandList>
              {loading && <div className="py-6 text-center text-sm text-gray-400">Searching...</div>}
              {!loading && <CommandEmpty>No results.</CommandEmpty>}
              <CommandGroup>
                {results.map((entity) => (
                  <CommandItem key={entity._id} onSelect={() => toggle(entity)} className="cursor-pointer">
                    <Checkbox checked={selectedIds.includes(entity._id)} className="mr-2" />
                    {entity.name || entity.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const emptyForm = {
  name: '',
  description: '',
  image: '',
  entityType: 'product' as CollectionEntityType,
  type: 'manual' as CollectionType,
  isActive: true,
  products: [] as string[],
  brands: [] as string[],
  rule: {
    category: '',
    isFeatured: false,
    editorsPick: false,
    isCurated: false,
    sort: 'none' as 'none' | 'newest',
    limit: 8,
  },
};

export function Collections() {
  const dispatch = useDispatch<AppDispatch>();
  const { collections, loading } = useSelector((state: RootState) => state.collection);
  const stats = useScreenStats<{ total: number; active: number; inactive: number; ruleBased: number }>('admin', 'collections', collections);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    dispatch(fetchCollections());
  }, [dispatch]);

  const openCreate = () => {
    setEditingId(null);
    setFormData(emptyForm);
    setIsDialogOpen(true);
  };

  const openEdit = (collection: Collection) => {
    setEditingId(collection._id);
    setFormData({
      name: collection.name,
      description: collection.description || '',
      image: collection.image || '',
      entityType: collection.entityType,
      type: collection.type,
      isActive: collection.isActive,
      products: collection.products || [],
      brands: collection.brands || [],
      rule: {
        category: collection.rule?.category || '',
        isFeatured: collection.rule?.isFeatured || false,
        editorsPick: collection.rule?.editorsPick || false,
        isCurated: collection.rule?.isCurated || false,
        sort: collection.rule?.sort || 'none',
        limit: collection.rule?.limit || 8,
      },
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Partial<Collection> = {
      name: formData.name,
      description: formData.description || undefined,
      image: formData.image || undefined,
      entityType: formData.entityType,
      type: formData.type,
      isActive: formData.isActive,
      products: formData.type === 'manual' && formData.entityType === 'product' ? formData.products : [],
      brands: formData.type === 'manual' && formData.entityType === 'brand' ? formData.brands : [],
      rule: formData.type === 'rule' ? {
        category: formData.rule.category || undefined,
        ...(formData.entityType === 'product' ? { isFeatured: formData.rule.isFeatured, editorsPick: formData.rule.editorsPick } : {}),
        ...(formData.entityType === 'brand' ? { isCurated: formData.rule.isCurated } : {}),
        sort: formData.rule.sort === 'newest' ? 'newest' : undefined,
        limit: formData.rule.limit,
      } : {},
    };

    if (editingId) {
      await dispatch(updateCollectionThunk({ id: editingId, data: payload }));
    } else {
      await dispatch(createCollectionThunk(payload));
    }
    setIsDialogOpen(false);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Delete this collection? It will stop appearing on the homepage immediately.')) {
      dispatch(deleteCollectionThunk(id));
    }
  };

  const sorted = [...collections].sort((a, b) => a.displayOrder - b.displayOrder);
  // What the table shows. `sorted` stays the homepage order that the arrows edit; a header sort is only a view of it.
  const view = useSort(sorted, {
    order: (c: any) => c.displayOrder,
    name: (c: any) => c.name,
    contents: (c: any) => `${c.entityType}|${c.type}|${c.entityType === 'product' ? c.products?.length : c.brands?.length}`,
    status: (c: any) => (c.isActive ? 1 : 0),
  }, { status: 'desc' });
  const canReorder = !view.sort || (view.sort.key === 'order' && view.sort.dir === 'asc');

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    dispatch(reorderCollectionsThunk(reordered.map((c) => c._id)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Collections</h1>
          <p className="text-sm text-muted-foreground mt-1">The sections on the storefront homepage. Use the arrows to set their order; changes show straight away.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />New collection</Button>
      </div>

      <StatTiles
        tiles={[
          { label: 'Collections', value: stats?.total, hint: 'Homepage sections', icon: StatLayoutGrid, tone: 'neutral' },
          { label: 'Active', value: stats?.active, hint: 'Showing on the storefront', icon: StatEye, tone: 'success' },
          { label: 'Inactive', value: stats?.inactive, hint: 'Hidden from customers', icon: StatEyeOff, tone: 'neutral' },
          { label: 'Rule-based', value: stats?.ruleBased, hint: 'Fill themselves automatically', icon: StatWand2, tone: 'info' },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b">
                <SortHead plain label="Order" sortKey="order" sort={view.sort} onSort={view.toggle} className="pl-5 py-2.5 pr-3 font-medium w-16" />
                <SortHead plain label="Collection" sortKey="name" sort={view.sort} onSort={view.toggle} className="py-2.5 pr-6 font-medium" />
                <SortHead plain label="Contents" sortKey="contents" sort={view.sort} onSort={view.toggle} className="py-2.5 pr-6 font-medium w-56" />
                <SortHead plain label="Status" sortKey="status" sort={view.sort} onSort={view.toggle} className="py-2.5 pr-6 font-medium w-36" />
                <th className="py-2.5 pr-5 w-40" />
              </tr>
            </thead>
            <tbody>
              {loading && sorted.length === 0 && Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-b h-14"><td colSpan={5} className="px-5"><Skeleton className="h-4 w-1/2" /></td></tr>
              ))}
              {view.rows.map((collection) => {
                const index = sorted.indexOf(collection);
                return (
                <tr key={collection._id} className="border-b last:border-b-0 h-14 hover:bg-muted/40 transition-colors">
                  <td className="pl-5 py-2 pr-3">
                    <div className="flex flex-col">
                      <button type="button" disabled={!canReorder || index === 0} title={canReorder ? undefined : 'Clear the sort to reorder'} onClick={() => move(index, -1)} aria-label={`Move ${collection.name} up`} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canReorder || index === sorted.length - 1} title={canReorder ? undefined : 'Clear the sort to reorder'} onClick={() => move(index, 1)} aria-label={`Move ${collection.name} down`} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                  <td className="py-2 pr-6">
                    <p className="font-medium truncate max-w-[320px]">{collection.name}</p>
                    {collection.description && <p className="text-xs text-muted-foreground truncate max-w-[320px]">{collection.description}</p>}
                  </td>
                  <td className="py-2 pr-6 text-muted-foreground">
                    <span className="capitalize">{collection.entityType}s</span> ·{' '}
                    {collection.type === 'manual' ? `${collection.entityType === 'product' ? collection.products.length : collection.brands.length} hand-picked` : 'automatic'}
                  </td>
                  <td className="py-2 pr-6">
                    <DotLabel label={collection.isActive ? 'Active' : 'Inactive'} dot={collection.isActive ? 'bg-emerald-500' : 'bg-slate-400'} text={collection.isActive ? '' : 'text-muted-foreground'} />
                  </td>
                  <td className="py-2 pr-5">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => openEdit(collection)}>Edit</Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Delete ${collection.name}`} onClick={() => handleDelete(collection._id)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && sorted.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center py-14 px-4">
            <LayoutGrid className="h-9 w-9 text-muted-foreground/50 mb-3" />
            <p className="font-medium">No collections yet</p>
            <p className="text-sm text-muted-foreground mt-1">Create one to feature products or brands on the homepage.</p>
            <Button size="sm" className="mt-4" onClick={openCreate}>New collection</Button>
          </div>
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[520px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Collection' : 'New Collection'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Editor's Picks"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Shown under the section heading"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="image">Image URL</Label>
              <Input
                id="image"
                value={formData.image}
                onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                placeholder="Optional banner image"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Shows</Label>
                <Select
                  value={formData.entityType}
                  onValueChange={(v) => setFormData({ ...formData, entityType: v as CollectionEntityType, products: [], brands: [] })}
                  disabled={!!editingId}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="product">Products</SelectItem>
                    <SelectItem value="brand">Brands</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Source</Label>
                <Select value={formData.type} onValueChange={(v) => setFormData({ ...formData, type: v as CollectionType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Hand-picked</SelectItem>
                    <SelectItem value="rule">Rule-based</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {formData.type === 'manual' ? (
              <div className="space-y-2">
                <Label>{formData.entityType === 'product' ? 'Products' : 'Brands'}</Label>
                <EntityPicker
                  entityType={formData.entityType}
                  selectedIds={formData.entityType === 'product' ? formData.products : formData.brands}
                  onChange={(ids) => setFormData({
                    ...formData,
                    ...(formData.entityType === 'product' ? { products: ids } : { brands: ids }),
                  })}
                />
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-gray-100 bg-gray-50/50 p-4">
                <div className="space-y-2">
                  <Label htmlFor="rule-category">Category (optional)</Label>
                  <Input
                    id="rule-category"
                    value={formData.rule.category}
                    onChange={(e) => setFormData({ ...formData, rule: { ...formData.rule, category: e.target.value } })}
                    placeholder="Leave blank for any category"
                  />
                </div>
                {formData.entityType === 'product' ? (
                  <>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="rule-featured"
                        checked={formData.rule.isFeatured}
                        onCheckedChange={(v) => setFormData({ ...formData, rule: { ...formData.rule, isFeatured: !!v } })}
                      />
                      <Label htmlFor="rule-featured" className="cursor-pointer font-normal">Featured products only</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="rule-editors-pick"
                        checked={formData.rule.editorsPick}
                        onCheckedChange={(v) => setFormData({ ...formData, rule: { ...formData.rule, editorsPick: !!v } })}
                      />
                      <Label htmlFor="rule-editors-pick" className="cursor-pointer font-normal">
                        Editor's Picks only
                      </Label>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="rule-curated"
                      checked={formData.rule.isCurated}
                      onCheckedChange={(v) => setFormData({ ...formData, rule: { ...formData.rule, isCurated: !!v } })}
                    />
                    <Label htmlFor="rule-curated" className="cursor-pointer font-normal">Curated brands only</Label>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Order</Label>
                    <Select
                      value={formData.rule.sort}
                      onValueChange={(v) => setFormData({ ...formData, rule: { ...formData.rule, sort: v as 'none' | 'newest' } })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Default</SelectItem>
                        <SelectItem value="newest">Newest first</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rule-limit">Max items</Label>
                    <Input
                      id="rule-limit"
                      type="number"
                      min={1}
                      max={24}
                      value={formData.rule.limit}
                      onChange={(e) => setFormData({ ...formData, rule: { ...formData.rule, limit: Number(e.target.value) } })}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-gray-100 p-4">
              <div>
                <Label htmlFor="is-active" className="cursor-pointer">Active</Label>
                <p className="text-xs text-gray-500">Shown on the homepage immediately when on</p>
              </div>
              <Switch
                id="is-active"
                checked={formData.isActive}
                onCheckedChange={(v) => setFormData({ ...formData, isActive: v })}
              />
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingId ? 'Save Changes' : 'Create Collection'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
