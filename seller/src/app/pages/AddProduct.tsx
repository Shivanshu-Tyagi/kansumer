import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { addProduct, updateProduct } from '../store/slices/productsSlice';
import { fetchMyBrands, isListable } from '../store/slices/brandSlice';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { useNavigate, useParams, Link } from 'react-router';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { toast } from 'sonner';
import { ArrowLeft, Check, ImagePlus, X, Loader2, Award, AlertTriangle, Circle } from 'lucide-react';
import { productAPI, uploadAPI } from '../services/endpoints';
import { CATEGORIES } from '../data/categories';
import { getImageUrl } from '../utils/imageHelper';
import { listingProblems } from '../utils/listingRules';
import { WarehouseStock, StockCells, StockItem, activeWarehouses, cellsFromRows, rowsFromCells, cellKey } from '../components/WarehouseStock';
import { VariantsEditor, VariantsState, emptyVariants, variantsFromProduct, buildVariantPayload, variantLabel } from '../components/VariantsEditor';

// Module-level on purpose: defined inside the page they'd be a new component type
// on every keystroke, remounting the inputs and dropping focus after each letter.
function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card">
      <div className="px-5 py-4 border-b">
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className="p-5 space-y-5">{children}</div>
    </section>
  );
}
const FieldError = ({ message }: { message?: string }) =>
  message ? <p role="alert" className="text-xs text-[var(--destructive)] mt-1">{message}</p> : null;
const Opt = ({ children }: { children: React.ReactNode }) => <span className="text-muted-foreground font-normal"> · {children}</span>;

const wholeDays = (field: string, raw: string, max: number, label: string) => {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= max
    ? []
    : [{ field, message: `${label} is required: a whole number from 0 to ${max}.` }];
};

const PLAIN_KEY = 'plain';

export function AddProduct() {
  const { id } = useParams();
  const isEdit = !!id;
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [loading, setLoading] = React.useState(false);
  const [fetching, setFetching] = React.useState(isEdit);
  const [uploading, setUploading] = React.useState(false);
  // Reasons are shown once a field has been visited, or after a submit attempt
  const [attempted, setAttempted] = React.useState(false);
  const [touched, setTouched] = React.useState<Set<string>>(new Set());
  // Admin review state + reason of the product being edited (drives the banner and the resubmit message)
  const [review, setReview] = React.useState<{ status: string; reason?: string } | null>(null);

  const { brands, loaded: brandLoaded } = useSelector((state: RootState) => state.sellerBrand);
  // A product can go under any of the seller's brands that admin has verified
  const listableBrands = brands.filter(isListable);
  const brandVerified = listableBrands.length > 0;
  const [brandId, setBrandId] = React.useState('');
  const onboardingProfile = useSelector((state: RootState) => state.onboarding.profile);
  const sellerSla = onboardingProfile?.agreement?.sla;
  const warehouses = activeWarehouses(onboardingProfile);
  // Stock is typed per warehouse whenever the seller has at least one
  const useWarehouses = warehouses.length > 0;
  const [whCells, setWhCells] = React.useState<StockCells>({});

  React.useEffect(() => {
    if (!brandLoaded) dispatch(fetchMyBrands());
  }, [dispatch, brandLoaded]);

  // With a single usable brand there is nothing to choose
  React.useEffect(() => {
    if (!isEdit && !brandId && listableBrands.length === 1) setBrandId(listableBrands[0]._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, listableBrands.length, brandId]);

  // Warehouses come from the seller's profile
  React.useEffect(() => {
    if (!onboardingProfile) dispatch(fetchOnboarding());
  }, [dispatch, onboardingProfile]);

  const categoriesData = CATEGORIES;
  const [availableSubcategories, setAvailableSubcategories] = React.useState<string[]>([]);

  const [formData, setFormData] = React.useState({
    title: '',
    shortDescription: '',
    longDescription: '',
    price: '',
    stock: '',
    category: '',
    subcategory: '',
    sku: '',
    compareAtPrice: '',
    cost: '',
    lowStockThreshold: '',
    weight: '',
    weightUnit: 'kg',
    metaTitle: '',
    metaDescription: '',
    // Asked per product; prefilled from the seller's agreement
    dispatchTimeDays: String(sellerSla?.dispatchTimeDays ?? 2),
    returnWindowDays: String(sellerSla?.returnWindowDays ?? 7),
  });

  const [variants, setVariants] = React.useState<VariantsState>(emptyVariants);
  // The product being edited, kept so its warehouse stock can be shown once the warehouses have loaded
  const loadedProduct = React.useRef<any>(null);
  const [loadedTick, setLoadedTick] = React.useState(0);
  const [existingImages, setExistingImages] = React.useState<string[]>([]);
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [previews, setPreviews] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (isEdit) {
      const fetchProduct = async () => {
        try {
          const response = await productAPI.getById(id);
          const product = response.data.data || response.data;
          setFormData({
            title: product.title,
            shortDescription: product.shortDescription,
            longDescription: product.longDescription,
            price: product.price.toString(),
            stock: product.stock.toString(),
            category: product.category,
            subcategory: product.subcategory || '',
            sku: product.sku,
            compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
            cost: product.cost ? String(product.cost) : '',
            lowStockThreshold: product.lowStockThreshold != null ? String(product.lowStockThreshold) : '',
            weight: product.weight ? String(product.weight) : '',
            weightUnit: product.weightUnit || 'kg',
            metaTitle: product.metaTitle || '',
            metaDescription: product.metaDescription || '',
            // Products listed before per-product SLAs show the seller's defaults
            dispatchTimeDays: String(product.dispatchTimeDays ?? sellerSla?.dispatchTimeDays ?? 2),
            returnWindowDays: String(product.returnWindowDays ?? sellerSla?.returnWindowDays ?? 7),
          });
          setVariants(variantsFromProduct(product));
          setBrandId(String(product.brand?._id || product.brand || ''));
          loadedProduct.current = product;
          setLoadedTick((t) => t + 1);
          setReview({ status: product.status, reason: product.rejectionReason });
          setExistingImages(product.images || []);
        } catch (error) {
          toast.error('Failed to fetch product details');
          navigate('/products');
        } finally {
          setFetching(false);
        }
      };
      fetchProduct();
    }
  }, [id, isEdit, navigate]);

  // Show the product's stock per warehouse once both the product and the warehouses are in.
  // A product from before warehouses existed has its whole stock placed in the default warehouse.
  React.useEffect(() => {
    const product = loadedProduct.current;
    if (!product || !warehouses.length) return;
    const rows: any[] = product.stockByLocation || [];
    const loaded = variantsFromProduct(product);
    const items: StockItem[] = loaded.enabled ? loaded.rows.map((r) => ({ key: r.key, label: variantLabel(r) })) : [{ key: PLAIN_KEY, label: '' }];
    const skuByKey = Object.fromEntries(loaded.rows.map((r) => [r.key, r.sku]));
    const skuOf = (k: string) => (loaded.enabled ? skuByKey[k] ?? null : null);
    let cells: StockCells;
    if (rows.length) {
      cells = cellsFromRows(items, rows, skuOf);
    } else {
      cells = {};
      const home = warehouses[0].locationId;
      if (loaded.enabled) loaded.rows.forEach((r) => { cells[cellKey(r.key, home)] = r.stock; });
      else cells[cellKey(PLAIN_KEY, home)] = String(product.stock ?? 0);
    }
    setWhCells(cells);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedTick, warehouses.length]);

  React.useEffect(() => {
    if (formData.category && categoriesData.length > 0) {
      const selectedCategory = categoriesData.find(c => c.category === formData.category);
      if (selectedCategory) {
        setAvailableSubcategories(selectedCategory.subcategories);
      } else {
        setAvailableSubcategories([]);
      }
    } else {
      setAvailableSubcategories([]);
    }
  }, [formData.category, categoriesData]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length + selectedFiles.length + existingImages.length > 5) {
      toast.error('Maximum 5 images allowed');
      return;
    }
    setSelectedFiles([...selectedFiles, ...files]);
    touch('images');
    const newPreviews = files.map((file) => URL.createObjectURL(file));
    setPreviews([...previews, ...newPreviews]);
  };

  const removeNewFile = (index: number) => {
    const newFiles = [...selectedFiles];
    newFiles.splice(index, 1);
    setSelectedFiles(newFiles);

    const newPreviews = [...previews];
    URL.revokeObjectURL(newPreviews[index]);
    newPreviews.splice(index, 1);
    setPreviews(newPreviews);
  };

  const removeExistingImage = (index: number) => {
    const newImages = [...existingImages];
    newImages.splice(index, 1);
    setExistingImages(newImages);
  };

  // What the warehouse table is stocking: the product itself, or each variant
  const stockItems: StockItem[] = variants.enabled
    ? variants.rows.map((r) => ({ key: r.key, label: variantLabel(r) }))
    : [{ key: PLAIN_KEY, label: '' }];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!formData.category || !formData.subcategory) {
      toast.error(formData.category ? 'Choose a subcategory' : 'Choose a category');
      return;
    }
    if (problems.length) {
      toast.error(problems.length === 1 ? problems[0].message : `Fix ${problems.length} things before submitting`);
      const target = { images: 'photos', variants: 'variants', stock: 'stock-section' }[problems[0].field] || problems[0].field;
      const el = document.getElementById(target);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (el as HTMLElement | null)?.focus?.({ preventScroll: true });
      return;
    }
    setLoading(true);

    try {
      let finalImages = [...existingImages];

      if (selectedFiles.length > 0) {
        setUploading(true);
        const uploadRes = await uploadAPI.multiple(selectedFiles);
        const newPaths = uploadRes.data.filenames;
        finalImages = [...finalImages, ...newPaths];
        setUploading(false);
      }

      let variantFields: { options: any[]; variants: any[] } = { options: [], variants: [] };
      let price = parseFloat(formData.price);
      let stock = parseInt(formData.stock);
      let stockByLocation: any[] | undefined;
      const skuByKey: Record<string, string> = {};
      if (variants.enabled) {
        const built = buildVariantPayload(variants, formData.sku.trim().toUpperCase() || 'SKU');
        if ('error' in built) {
          toast.error(built.error);
          setLoading(false);
          return;
        }
        variantFields = built;
        variants.rows.forEach((r, i) => { skuByKey[r.key] = built.variants[i].sku; });
        // Shown on listings as "From ₹…" and used for the MRP check; the
        // server derives both again from the variants
        price = Math.min(...built.variants.map((v) => v.price));
        stock = built.variants.reduce((sum, v) => sum + v.stock, 0);
      }
      if (useWarehouses) {
        const res = rowsFromCells(stockItems, warehouses, whCells, (k) => (variants.enabled ? skuByKey[k] ?? null : null));
        if ('error' in res) {
          toast.error(res.error);
          setLoading(false);
          return;
        }
        stockByLocation = res.rows;
        // The server derives every total from the warehouse rows; these keep the payload consistent with them
        stock = res.rows.reduce((sum, r) => sum + r.stock, 0);
        if (variants.enabled) {
          variantFields = {
            ...variantFields,
            variants: variantFields.variants.map((v) => ({ ...v, stock: res.rows.filter((r) => r.variantSku === v.sku).reduce((n, r) => n + r.stock, 0) })),
          };
        }
      }
      const compareAtPrice = parseFloat(formData.compareAtPrice);

      const productData = {
        ...formData,
        price,
        compareAtPrice,
        cost: formData.cost ? parseFloat(formData.cost) : 0,
        lowStockThreshold: formData.lowStockThreshold ? parseInt(formData.lowStockThreshold) : undefined,
        weight: formData.weight ? parseFloat(formData.weight) : 0,
        dispatchTimeDays: parseInt(formData.dispatchTimeDays, 10),
        returnWindowDays: parseInt(formData.returnWindowDays, 10),
        ...(brandId ? { brandId } : {}),
        stock,
        ...(stockByLocation ? { stockByLocation } : {}),
        ...variantFields,
        sku: formData.sku.toUpperCase(),
        images: finalImages,
      };

      if (isEdit) {
        await dispatch(updateProduct({ id: id as string, data: productData })).unwrap();
        toast.success(
          review?.status === 'rejected'
            ? 'Product updated and resubmitted for admin approval'
            : 'Product updated successfully'
        );
      } else {
        await dispatch(addProduct(productData)).unwrap();
        toast.success('Product submitted for admin approval — it goes live once approved');
      }
      navigate('/products');
    } catch (error: any) {
      // The thunks reject with the server's own reason (a string); uploads/other failures arrive as axios errors
      const detail = error?.response?.data?.errors?.map((e: any) => e.message).join(' ');
      toast.error(typeof error === 'string' ? error : detail || error?.response?.data?.message || (isEdit ? 'Failed to update product' : 'Failed to add product'));
    } finally {
      setLoading(false);
      setUploading(false);
    }
  };

  if (fetching) {
    return (
      <div className="max-w-5xl space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid lg:grid-cols-3 gap-6">
          <Skeleton className="lg:col-span-2 h-96 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  const set = (patch: Partial<typeof formData>) => setFormData({ ...formData, ...patch });
  const photoCount = existingImages.length + selectedFiles.length;
  const coreProblems: { field: string; message: string }[] = listingProblems({
    title: formData.title,
    shortDescription: formData.shortDescription,
    longDescription: formData.longDescription,
    price: formData.price,
    compareAtPrice: formData.compareAtPrice,
    variantPrices: variants.enabled ? variants.rows.map((r) => r.price) : [],
    photoCount,
  });
  const anyWarehouseStock = Object.values(whCells).some((v) => v.trim() !== '');
  const problems = [
    ...(brands.length > 1 && !brandId ? [{ field: 'brandId', message: 'Choose which of your brands this product belongs to.' }] : []),
    ...(!formData.sku.trim() ? [{ field: 'sku', message: 'A SKU is required: your own code for this product.' }] : []),
    ...(useWarehouses && !anyWarehouseStock ? [{ field: 'stock', message: 'Enter the stock in at least one warehouse (0 is fine).' }] : []),
    ...(!useWarehouses && !variants.enabled && formData.stock.trim() === '' ? [{ field: 'stock', message: 'Enter how many units you have in stock (0 is fine).' }] : []),
    ...wholeDays('dispatchTimeDays', formData.dispatchTimeDays, 30, 'Dispatch time'),
    ...wholeDays('returnWindowDays', formData.returnWindowDays, 90, 'Return window'),
    ...coreProblems,
  ];
  const touch = (f: string) => setTouched((prev) => (prev.has(f) ? prev : new Set(prev).add(f)));
  const err = (f: string) => (attempted || touched.has(f) ? problems.find((p) => p.field === f)?.message : undefined);
  const priceNum = parseFloat(formData.price);
  const mrpNum = parseFloat(formData.compareAtPrice);
  const costNum = parseFloat(formData.cost);
  const discount = mrpNum > priceNum && priceNum > 0 ? Math.round((1 - priceNum / mrpNum) * 100) : 0;
  const margin = costNum > 0 && priceNum > 0 ? Math.round(((priceNum - costNum) / priceNum) * 100) : null;

  // What an admin looks at when reviewing — shown as a checklist so the seller
  // can see what's missing before submitting, not after a rejection
  const priced = variants.enabled ? true : formData.price !== '' && (useWarehouses ? anyWarehouseStock : formData.stock !== '');
  const checklist = [
    { label: 'Title and SKU', done: !!formData.title.trim() && !!formData.sku.trim() },
    { label: 'Category and subcategory', done: !!formData.category && !!formData.subcategory },
    { label: 'Summary and description', done: !!formData.shortDescription.trim() && !!formData.longDescription.trim() },
    { label: variants.enabled ? 'Options with prices, and an MRP' : 'Price, MRP and stock', done: priced && !problems.some((p) => ['price', 'variants', 'compareAtPrice'].includes(p.field)) },
    { label: 'Dispatch time and return window', done: !problems.some((p) => ['dispatchTimeDays', 'returnWindowDays'].includes(p.field)) },
    { label: 'At least one photo', done: photoCount > 0 },
  ];
  const missing = checklist.filter((c) => !c.done).length;

  const reviewStatus = review?.status;
  const submitLabel = isEdit ? (reviewStatus === 'rejected' ? 'Save & resubmit' : 'Save changes') : 'Submit for approval';
  const STATUS_PILL: Record<string, { label: string; dot: string }> = {
    approved: { label: 'Live', dot: 'bg-[var(--success)]' },
    pending: { label: 'Awaiting approval', dot: 'bg-[var(--warning)]' },
    rejected: { label: 'Rejected', dot: 'bg-[var(--destructive)]' },
    blocked: { label: 'Blocked', dot: 'bg-[var(--destructive)]' },
  };
  const pill = reviewStatus ? STATUS_PILL[reviewStatus] || null : null;

  return (
    <div className="max-w-5xl space-y-6 pb-24 lg:pb-12">
      <div>
        <button type="button" onClick={() => navigate('/products')} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="h-4 w-4" />
          Products
        </button>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{isEdit ? 'Edit product' : 'Add a product'}</h1>
          {pill && (
            <span className="inline-flex items-center gap-2 text-sm font-medium">
              <span className={`h-2 w-2 rounded-full ${pill.dot}`} aria-hidden />
              {pill.label}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          {isEdit ? 'Changes to a live product show straight away.' : 'New listings are reviewed by our team before they appear to customers.'}
        </p>
      </div>

      {isEdit && review && (review.status === 'rejected' || review.status === 'blocked') && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--destructive)]/30 bg-[var(--destructive)]/5 p-4 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--destructive)]" />
          <div>
            <p className="font-medium">{review.status === 'blocked' ? 'Blocked' : 'Rejected'} by admin: {review.reason || 'no reason given'}</p>
            <p className="text-muted-foreground mt-1">
              {review.status === 'rejected'
                ? 'Fix the issue and save — the product goes back for review automatically.'
                : "Edits won't resubmit a blocked product. Contact support to have the block lifted."}
            </p>
          </div>
        </div>
      )}
      {isEdit && review?.status === 'pending' && (
        <div className="rounded-xl border bg-secondary/40 p-4 text-sm text-muted-foreground">
          This product is waiting for admin approval and isn't visible to customers yet. You can still edit it.
        </div>
      )}

      {!isEdit && brandLoaded && !brandVerified && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning)]/5 p-4 text-[var(--warning)]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold text-sm">{brands.length ? (brands.length > 1 ? 'None of your brands is verified yet' : 'Your brand is awaiting admin verification') : "You haven't created a brand yet"}</p>
            <p className="text-sm mt-0.5">
              Listings go out under your brand, so it must be verified first.{' '}
              <Link to="/brand" className="font-medium underline underline-offset-2">
                {brands.length ? 'Check status' : 'Create your first brand'}
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6">
            <Section title="Basics">
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" value={formData.title} onChange={(e) => set({ title: e.target.value })} onBlur={() => touch('title')} aria-invalid={!!err('title')} placeholder="e.g. Hand-poured soy candle, fig & cedar" required />
                <FieldError message={err('title')} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sku">SKU</Label>
                  <Input id="sku" value={formData.sku} onChange={(e) => set({ sku: e.target.value.toUpperCase() })} onBlur={() => touch('sku')} aria-invalid={!!err('sku')} placeholder="e.g. CANDLE-FIG-01" required />
                  <FieldError message={err('sku')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="brandId">Brand</Label>
                  {brands.length > 1 || (isEdit && listableBrands.length > 1) ? (
                    <>
                      <Select value={brandId} onValueChange={(v) => { setBrandId(v); touch('brandId'); }}>
                        <SelectTrigger id="brandId" aria-invalid={!!err('brandId')}>
                          <SelectValue placeholder="Choose a brand" />
                        </SelectTrigger>
                        <SelectContent>
                          {brands.map((b) => (
                            <SelectItem key={b._id} value={b._id} disabled={!isListable(b) && b._id !== brandId}>
                              {b.name}{isListable(b) ? '' : ' (not verified yet)'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FieldError message={err('brandId')} />
                      {isEdit && review?.status === 'approved' && <p className="text-xs text-muted-foreground">Moving a live product to another brand sends it back for admin review.</p>}
                    </>
                  ) : (
                    <div className="flex h-9 items-center gap-2 rounded-md border bg-secondary/50 px-3 text-sm text-foreground/80">
                      <Award className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      {brands[0]?.name || '—'}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <Select value={formData.category} onValueChange={(value) => set({ category: value, subcategory: '' })}>
                    <SelectTrigger id="category">
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoriesData.map((cat) => (
                        <SelectItem key={cat.category} value={cat.category}>{cat.category}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subcategory">Subcategory</Label>
                  <Select value={formData.subcategory} onValueChange={(value) => set({ subcategory: value })} disabled={!formData.category}>
                    <SelectTrigger id="subcategory">
                      <SelectValue placeholder={formData.category ? 'Select a subcategory' : 'Choose a category first'} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableSubcategories.map((sub) => (
                        <SelectItem key={sub} value={sub}>{sub}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="shortDescription">Summary</Label>
                <Textarea id="shortDescription" rows={2} maxLength={500} value={formData.shortDescription} onChange={(e) => set({ shortDescription: e.target.value })} onBlur={() => touch('shortDescription')} aria-invalid={!!err('shortDescription')} placeholder="One or two sentences shown in listings" required />
                <FieldError message={err('shortDescription')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="longDescription">Description</Label>
                <Textarea id="longDescription" rows={6} value={formData.longDescription} onChange={(e) => set({ longDescription: e.target.value })} onBlur={() => touch('longDescription')} aria-invalid={!!err('longDescription')} placeholder="Materials, size, care, what's in the box…" required />
                <FieldError message={err('longDescription')} />
              </div>
            </Section>

            <Section title="Photos" hint="At least one photo is required. The first is the main one customers see; clear, well-lit photos get approved faster.">
              <span id="photos" tabIndex={-1} className="-mt-5 block outline-none" />
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                {existingImages.map((img, index) => (
                  <div key={`existing-${index}`} className="group relative aspect-square rounded-lg border overflow-hidden bg-secondary/50">
                    <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover" />
                    {index === 0 && <span className="absolute left-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">Main</span>}
                    <button type="button" onClick={() => removeExistingImage(index)} aria-label="Remove photo" className="absolute top-1 right-1 p-1 bg-white/95 rounded-full text-[var(--destructive)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shadow-sm">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {previews.map((preview, index) => (
                  <div key={`new-${index}`} className="group relative aspect-square rounded-lg border border-[var(--info)]/30 overflow-hidden bg-[var(--info)]/5">
                    <img src={preview} alt="" className="w-full h-full object-cover" />
                    {existingImages.length === 0 && index === 0 && <span className="absolute left-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">Main</span>}
                    <button type="button" onClick={() => removeNewFile(index)} aria-label="Remove photo" className="absolute top-1 right-1 p-1 bg-white/95 rounded-full text-[var(--destructive)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shadow-sm">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {photoCount < 5 && (
                  <label className="flex flex-col items-center justify-center aspect-square rounded-lg border-2 border-dashed hover:border-[var(--accent)]/50 hover:bg-[var(--accent)]/5 transition-colors cursor-pointer">
                    <ImagePlus className="h-5 w-5 text-muted-foreground mb-1" />
                    <span className="text-xs text-muted-foreground">Add photo</span>
                    <input type="file" multiple accept="image/*" className="hidden" onChange={handleImageSelect} />
                  </label>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{photoCount} of 5 photos</p>
              <FieldError message={err('images')} />
            </Section>

            <Section title="Pricing & stock" hint="Customers see the discount between your MRP and your selling price, so both have to be real.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="compareAtPrice">MRP (₹) <span className="text-[var(--destructive)]" aria-hidden>*</span></Label>
                  <Input id="compareAtPrice" type="number" step="0.01" min="0" value={formData.compareAtPrice} onChange={(e) => set({ compareAtPrice: e.target.value })} onBlur={() => touch('compareAtPrice')} aria-invalid={!!err('compareAtPrice')} placeholder="0.00" required />
                  {err('compareAtPrice') ? <FieldError message={err('compareAtPrice')} /> : discount > 0 ? <p className="text-xs text-[var(--success)]">Customers will see {discount}% off</p> : <p className="text-xs text-muted-foreground">The maximum retail price printed on the product or its packaging.</p>}
                </div>
                {variants.enabled ? (
                  <div className="space-y-2">
                    <Label>Selling price</Label>
                    <p className="rounded-lg border bg-secondary/50 px-3 py-2 text-sm text-muted-foreground">Set per option in the <strong>Options</strong> section below.</p>
                    <FieldError message={err('variants')} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="price">Selling price (₹) <span className="text-[var(--destructive)]" aria-hidden>*</span></Label>
                    <Input id="price" type="number" step="0.01" min="0" value={formData.price} onChange={(e) => set({ price: e.target.value })} onBlur={() => touch('price')} aria-invalid={!!err('price')} placeholder="0.00" required />
                    <FieldError message={err('price')} />
                  </div>
                )}
                {!variants.enabled && !useWarehouses && (
                  <div className="space-y-2">
                    <Label htmlFor="stock">Stock</Label>
                    <Input id="stock" type="number" min="0" value={formData.stock} onChange={(e) => set({ stock: e.target.value })} onBlur={() => touch('stock')} aria-invalid={!!err('stock')} placeholder="0" required />
                    <FieldError message={err('stock')} />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="cost">Your cost<Opt>optional, private</Opt></Label>
                  <Input id="cost" type="number" step="0.01" min="0" value={formData.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="0.00" />
                  {margin !== null && <p className="text-xs text-muted-foreground">{margin}% margin</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lowStockThreshold">Low-stock alert<Opt>units, default 10</Opt></Label>
                  <Input id="lowStockThreshold" type="number" min="0" value={formData.lowStockThreshold} onChange={(e) => set({ lowStockThreshold: e.target.value })} placeholder="10" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weight">Weight<Opt>optional</Opt></Label>
                  <div className="flex gap-2">
                    <Input id="weight" type="number" step="0.01" min="0" value={formData.weight} onChange={(e) => set({ weight: e.target.value })} placeholder="0" />
                    <select aria-label="Weight unit" value={formData.weightUnit} onChange={(e) => set({ weightUnit: e.target.value })} className="h-9 rounded-md border bg-transparent px-2 text-sm">
                      {['kg', 'g', 'lb', 'oz'].map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            </Section>

            {useWarehouses && !variants.enabled && (
              <Section title="Stock by warehouse" hint="Enter how many units are in each warehouse. Orders ship from the warehouse that can fill them, and stock is taken from there.">
                <span id="stock-section" tabIndex={-1} className="-mt-5 block outline-none" />
                <WarehouseStock warehouses={warehouses} items={stockItems} cells={whCells} onChange={(c) => { setWhCells(c); touch('stock'); }} describe="Stock" invalid={!!err('stock')} />
                <FieldError message={err('stock')} />
              </Section>
            )}
            {!useWarehouses && onboardingProfile && (
              <p className="rounded-xl border bg-secondary/40 p-4 text-sm text-muted-foreground">
                Want to track stock per warehouse? <Link to="/locations" className="font-medium text-foreground underline underline-offset-2">Add a warehouse</Link> first, and it will appear here.
              </p>
            )}

            <Section title="Dispatch & returns" hint="Customers see these on the product page. Orders that ship later than your dispatch time count against your seller record.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="dispatchTimeDays">Dispatch within (days) <span className="text-[var(--destructive)]" aria-hidden>*</span></Label>
                  <Input id="dispatchTimeDays" type="number" min="0" max="30" step="1" value={formData.dispatchTimeDays} onChange={(e) => set({ dispatchTimeDays: e.target.value })} onBlur={() => touch('dispatchTimeDays')} aria-invalid={!!err('dispatchTimeDays')} />
                  {err('dispatchTimeDays') ? <FieldError message={err('dispatchTimeDays')} /> : <p className="text-xs text-muted-foreground">Days from order to handing it to the courier. 0 = same day.</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="returnWindowDays">Return window (days) <span className="text-[var(--destructive)]" aria-hidden>*</span></Label>
                  <Input id="returnWindowDays" type="number" min="0" max="90" step="1" value={formData.returnWindowDays} onChange={(e) => set({ returnWindowDays: e.target.value })} onBlur={() => touch('returnWindowDays')} aria-invalid={!!err('returnWindowDays')} />
                  {err('returnWindowDays') ? <FieldError message={err('returnWindowDays')} /> : <p className="text-xs text-muted-foreground">Days after delivery a customer can return it. 0 = not returnable.</p>}
                </div>
              </div>
            </Section>

            <span id="variants" tabIndex={-1} className="block outline-none" />
            <VariantsEditor state={variants} onChange={setVariants} defaultPrice={formData.price} hideStock={useWarehouses} />

            {useWarehouses && variants.enabled && variants.rows.length > 0 && (
              <Section title="Stock by warehouse" hint="Enter how many units of each option are in each warehouse.">
                <span id="stock-section" tabIndex={-1} className="-mt-5 block outline-none" />
                <WarehouseStock warehouses={warehouses} items={stockItems} cells={whCells} onChange={(c) => { setWhCells(c); touch('stock'); }} invalid={!!err('stock')} />
                <FieldError message={err('stock')} />
              </Section>
            )}

            <details className="rounded-xl border bg-card group">
              <summary className="cursor-pointer select-none px-5 py-4 flex items-center justify-between">
                <span className="font-semibold">Search listing (SEO)</span>
                <span className="text-xs text-muted-foreground group-open:hidden">Optional</span>
              </summary>
              <div className="px-5 pb-5 space-y-5 border-t pt-5">
                <div className="space-y-2">
                  <Label htmlFor="metaTitle">Page title<Opt>{formData.metaTitle.length}/70</Opt></Label>
                  <Input id="metaTitle" maxLength={70} value={formData.metaTitle} onChange={(e) => set({ metaTitle: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="metaDescription">Page description<Opt>{formData.metaDescription.length}/160</Opt></Label>
                  <Textarea id="metaDescription" rows={3} maxLength={160} value={formData.metaDescription} onChange={(e) => set({ metaDescription: e.target.value })} />
                </div>
              </div>
            </details>
          </div>

          <aside className="lg:sticky lg:top-20 space-y-4">
            <section className="rounded-xl border bg-card p-5 space-y-4">
              <div>
                <h2 className="font-semibold">{isEdit ? 'Save' : 'Ready to submit?'}</h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {isEdit
                    ? reviewStatus === 'rejected'
                      ? 'Saving sends it back to the admin for another look.'
                      : 'Your changes are saved to this listing.'
                    : 'An admin reviews it first, usually before it goes live.'}
                </p>
              </div>
              <ul className="space-y-2 text-sm">
                {checklist.map((c) => (
                  <li key={c.label} className="flex items-center gap-2.5">
                    {c.done ? (
                      <span className="h-4 w-4 rounded-full bg-[var(--success)] text-white flex items-center justify-center shrink-0">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                    )}
                    <span className={c.done ? 'text-muted-foreground' : ''}>{c.label}</span>
                  </li>
                ))}
              </ul>
              <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur p-3 flex gap-2 lg:static lg:border-0 lg:bg-transparent lg:backdrop-blur-none lg:p-0 lg:flex-col">
                <Button type="submit" disabled={loading || uploading || (!isEdit && !brandVerified)} className="flex-1 lg:w-full h-11">
                  {loading || uploading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {uploading ? 'Uploading photos…' : 'Saving…'}
                    </span>
                  ) : (
                    submitLabel
                  )}
                </Button>
                <Button type="button" variant="outline" className="h-11" onClick={() => navigate('/products')} disabled={loading}>
                  Cancel
                </Button>
              </div>
              {missing > 0 && <p className="text-xs text-muted-foreground hidden lg:block">{missing} required item{missing === 1 ? '' : 's'} still to fill in.</p>}
            </section>
          </aside>
        </div>
      </form>
    </div>
  );
}
