import { useState, useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import {
  fetchCollections,
  createCollectionThunk,
  updateCollectionThunk,
  deleteCollectionThunk,
  reorderCollectionsThunk,
  Collection,
  CollectionEntityType,
  CollectionType,
} from '../store/slices/collectionSlice';
import { productAPI, brandAPI } from '../services/api';
import {
  Plus, Edit2, Trash2, LayoutGrid, Loader2, ArrowUp, ArrowDown, X, Search,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Checkbox } from '../components/ui/checkbox';
import { Badge } from '../components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '../components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import {
  Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem,
} from '../components/ui/command';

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

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    dispatch(reorderCollectionsThunk(reordered.map((c) => c._id)));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Collections</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage homepage sections — order, activate, and configure what each one shows, without a deploy.
          </p>
        </div>
        <Button onClick={openCreate} className="flex items-center gap-2">
          <Plus className="h-4 w-4" /> New Collection
        </Button>
      </div>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-blue-600" />
              Homepage Sections
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                <TableHead className="font-semibold py-4">Order</TableHead>
                <TableHead className="font-semibold">Name</TableHead>
                <TableHead className="font-semibold">Shows</TableHead>
                <TableHead className="font-semibold">Source</TableHead>
                <TableHead className="font-semibold">Status</TableHead>
                <TableHead className="font-semibold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((collection, index) => (
                <TableRow key={collection._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                  <TableCell className="py-4">
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                        className="text-gray-400 hover:text-gray-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === sorted.length - 1}
                        onClick={() => move(index, 1)}
                        className="text-gray-400 hover:text-gray-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold text-gray-900">{collection.name}</p>
                    {collection.description && (
                      <p className="text-xs text-gray-500 max-w-xs truncate">{collection.description}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600 capitalize">{collection.entityType}s</TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {collection.type === 'manual'
                      ? `${collection.entityType === 'product' ? collection.products.length : collection.brands.length} hand-picked`
                      : 'Rule-based'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={collection.isActive ? 'default' : 'secondary'} className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {collection.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={() => openEdit(collection)} className="h-8 gap-1.5">
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDelete(collection._id)}
                        className="h-8 gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {sorted.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center">
                    <LayoutGrid className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 font-medium">No collections yet</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
