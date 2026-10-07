import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { addProduct, updateProduct } from '../store/slices/productsSlice';
import { fetchMyBrand } from '../store/slices/brandSlice';
import { useNavigate, useParams, Link } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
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
import { ArrowLeft, Save, ImagePlus, X, Loader2, Award, AlertTriangle } from 'lucide-react';
import { productAPI, uploadAPI, categoryAPI } from '../services/endpoints';
import { CATEGORIES } from '../data/categories';
import { getImageUrl } from '../utils/imageHelper';
import { VariantsEditor, VariantsState, emptyVariants, variantsFromProduct, buildVariantPayload } from '../components/VariantsEditor';

export function AddProduct() {
  const { id } = useParams();
  const isEdit = !!id;
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [loading, setLoading] = React.useState(false);
  const [fetching, setFetching] = React.useState(isEdit);
  const [uploading, setUploading] = React.useState(false);

  const { brand, loaded: brandLoaded } = useSelector((state: RootState) => state.sellerBrand);
  const brandVerified = brand?.verificationStatus === 'verified' && brand.isActive;

  React.useEffect(() => {
    if (!brandLoaded) dispatch(fetchMyBrand());
  }, [dispatch, brandLoaded]);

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
  });

  const [variants, setVariants] = React.useState<VariantsState>(emptyVariants);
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
          });
          setVariants(variantsFromProduct(product));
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

  React.useEffect(() => {
    if (formData.category && categoriesData.length > 0) {
      const selectedCategory = categoriesData.find(c => c.category === formData.category);
      if (selectedCategory) {
        setAvailableSubcategories(selectedCategory.subcategories);
      } else {
        setAvailableSubcategories([]);
      }
    }
  }, [formData.category, categoriesData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length + selectedFiles.length + existingImages.length > 5) {
      toast.error('Maximum 5 images allowed');
      return;
    }

    setSelectedFiles([...selectedFiles, ...files]);
    
    const newPreviews = files.map(file => URL.createObjectURL(file));
    setPreviews([...previews, ...newPreviews]);
  };

  const removeSelectedFile = (index: number) => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      if (variants.enabled) {
        const built = buildVariantPayload(variants, formData.sku.trim().toUpperCase() || 'SKU');
        if ('error' in built) {
          toast.error(built.error);
          setLoading(false);
          return;
        }
        variantFields = built;
        // Shown on listings as "From ₹…" and used for the MRP check; the
        // server derives both again from the variants
        price = Math.min(...built.variants.map((v) => v.price));
        stock = built.variants.reduce((sum, v) => sum + v.stock, 0);
      }
      const compareAtPrice = formData.compareAtPrice ? parseFloat(formData.compareAtPrice) : 0;
      if (compareAtPrice && compareAtPrice < price) {
        toast.error('MRP / compare-at price must be at least the listing price');
        setLoading(false);
        return;
      }

      const productData = {
        ...formData,
        price,
        compareAtPrice,
        cost: formData.cost ? parseFloat(formData.cost) : 0,
        lowStockThreshold: formData.lowStockThreshold ? parseInt(formData.lowStockThreshold) : undefined,
        weight: formData.weight ? parseFloat(formData.weight) : 0,
        stock,
        ...variantFields,
        sku: formData.sku.toUpperCase(),
        images: finalImages,
      };

      if (isEdit) {
        await dispatch(updateProduct({ id: id as string, data: productData })).unwrap();
        toast.success('Product updated successfully');
      } else {
        await dispatch(addProduct(productData)).unwrap();
        toast.success('Product added successfully');
      }
      navigate('/products');
    } catch (error: any) {
      toast.error(error.response?.data?.message || (isEdit ? 'Failed to update product' : 'Failed to add product'));
    } finally {
      setLoading(false);
      setUploading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/products')} className="rounded-xl">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{isEdit ? 'Edit Product' : 'Add New Product'}</h1>
          <p className="text-sm text-muted-foreground">
            {isEdit ? 'Update your product specifications and media.' : 'Create a new product listing in your shop.'}
          </p>
        </div>
      </div>

      {!isEdit && brandLoaded && !brandVerified && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning)]/5 p-4 text-[var(--warning)]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold text-sm">
              {brand ? 'Your brand is awaiting admin verification' : "You haven't created a brand profile yet"}
            </p>
            <p className="text-sm mt-0.5">
              New listings publish under your brand, so it must be verified first.{' '}
              <Link to="/brand" className="font-medium underline underline-offset-2">
                {brand ? 'Check status' : 'Create your brand profile'}
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border bg-secondary/50">
                <CardTitle className="text-base font-semibold">General Information</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">Product Title</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. Wireless Noise Cancelling Headphones"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Brand</Label>
                    <div className="flex h-9 items-center gap-2 rounded-md border border-border bg-secondary/50 px-3 text-sm text-foreground/80">
                      <Award className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      {brand?.name || '—'}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sku">SKU Code</Label>
                    <Input
                      id="sku"
                      value={formData.sku}
                      onChange={(e) => setFormData({ ...formData, sku: e.target.value.toUpperCase() })}
                      placeholder="e.g. WH-1000XM4"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="category">Category</Label>
                    <Select
                      value={formData.category}
                      onValueChange={(value) => {
                        setFormData({ ...formData, category: value, subcategory: '' });
                      }}
                      required
                    >
                      <SelectTrigger>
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
                    <Select
                      value={formData.subcategory}
                      onValueChange={(value) => setFormData({ ...formData, subcategory: value })}
                      disabled={!formData.category}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a subcategory" />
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
                  <Label htmlFor="shortDescription">Short Summary</Label>
                  <Textarea
                    id="shortDescription"
                    rows={2}
                    value={formData.shortDescription}
                    onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                    placeholder="A brief 1-2 sentence overview..."
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="longDescription">Detailed Description</Label>
                  <Textarea
                    id="longDescription"
                    rows={6}
                    value={formData.longDescription}
                    onChange={(e) => setFormData({ ...formData, longDescription: e.target.value })}
                    placeholder="Full product specifications and features..."
                    required
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border bg-secondary/50">
                <CardTitle className="text-base font-semibold">Inventory & Pricing</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                {variants.enabled ? (
                  <p className="rounded-lg border border-border bg-secondary/50 px-4 py-3 text-sm text-muted-foreground">
                    Price and stock are set per option in the <strong>Options</strong> section below.
                  </p>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="price">Listing Price (₹)</Label>
                    <Input
                      id="price"
                      type="number"
                      step="0.01"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stock">Available Stock</Label>
                    <Input
                      id="stock"
                      type="number"
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                      placeholder="0"
                      required
                    />
                  </div>
                </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                  <div className="space-y-2">
                    <Label htmlFor="compareAtPrice">MRP / Compare-at Price (₹) <span className="text-muted-foreground font-normal">optional</span></Label>
                    <Input id="compareAtPrice" type="number" step="0.01" min="0" value={formData.compareAtPrice}
                      onChange={(e) => setFormData({ ...formData, compareAtPrice: e.target.value })} placeholder="0.00" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cost">Cost per item (₹) <span className="text-muted-foreground font-normal">optional, private</span></Label>
                    <Input id="cost" type="number" step="0.01" min="0" value={formData.cost}
                      onChange={(e) => setFormData({ ...formData, cost: e.target.value })} placeholder="0.00" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lowStockThreshold">Low-stock alert at <span className="text-muted-foreground font-normal">units, default 10</span></Label>
                    <Input id="lowStockThreshold" type="number" min="0" value={formData.lowStockThreshold}
                      onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value })} placeholder="10" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="weight">Weight <span className="text-muted-foreground font-normal">optional</span></Label>
                    <div className="flex gap-2">
                      <Input id="weight" type="number" step="0.01" min="0" value={formData.weight}
                        onChange={(e) => setFormData({ ...formData, weight: e.target.value })} placeholder="0" />
                      <select aria-label="Weight unit" value={formData.weightUnit}
                        onChange={(e) => setFormData({ ...formData, weightUnit: e.target.value })}
                        className="h-9 rounded-md border border-border bg-transparent px-2 text-sm">
                        {['kg', 'g', 'lb', 'oz'].map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <VariantsEditor state={variants} onChange={setVariants} defaultPrice={formData.price} />

            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border bg-secondary/50">
                <CardTitle className="text-base font-semibold">Search listing (SEO)</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="metaTitle">Page title <span className="text-muted-foreground font-normal">{formData.metaTitle.length}/70</span></Label>
                  <Input id="metaTitle" maxLength={70} value={formData.metaTitle}
                    onChange={(e) => setFormData({ ...formData, metaTitle: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="metaDescription">Page description <span className="text-muted-foreground font-normal">{formData.metaDescription.length}/160</span></Label>
                  <Textarea id="metaDescription" rows={3} maxLength={160} value={formData.metaDescription}
                    onChange={(e) => setFormData({ ...formData, metaDescription: e.target.value })} />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="border-border shadow-sm">
              <CardHeader className="border-b border-border bg-secondary/50">
                <CardTitle className="text-base font-semibold">Product Media</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {existingImages.map((img, i) => (
                    <div key={`existing-${i}`} className="group relative aspect-square rounded-xl border border-border overflow-hidden bg-secondary/50">
                      <img
                        src={getImageUrl(img)}
                        alt="" 
                        className="w-full h-full object-cover" 
                      />
                      <button 
                        type="button"
                        onClick={() => removeExistingImage(i)}
                        className="absolute top-1 right-1 p-1 bg-white/90 rounded-full text-[var(--destructive)] opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {previews.map((preview, i) => (
                    <div key={`new-${i}`} className="group relative aspect-square rounded-xl border border-[var(--info)]/20 overflow-hidden bg-[var(--info)]/5">
                      <img src={preview} alt="" className="w-full h-full object-cover" />
                      <button 
                        type="button"
                        onClick={() => removeSelectedFile(i)}
                        className="absolute top-1 right-1 p-1 bg-white/90 rounded-full text-[var(--destructive)] opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  
                  {(existingImages.length + selectedFiles.length) < 5 && (
                    <label className="flex flex-col items-center justify-center aspect-square rounded-xl border-2 border-dashed border-border hover:border-[var(--info)]/40 hover:bg-[var(--info)]/5 transition-all cursor-pointer">
                      <ImagePlus className="h-6 w-6 text-muted-foreground mb-1" />
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Upload</span>
                      <input 
                        type="file" 
                        multiple 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleFileChange}
                      />
                    </label>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground italic text-center">Maximum 5 images. High quality JPEGs preferred.</p>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <Button
                type="submit"
                disabled={loading || uploading || (!isEdit && !brandVerified)}
                className="w-full py-6 rounded-xl shadow-lg shadow-blue-500/10"
              >
                {loading || uploading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {uploading ? 'Processing Images...' : 'Saving...'}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    {isEdit ? 'Update Listing' : 'Publish Product'}
                  </span>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full py-6 rounded-xl border-border"
                onClick={() => navigate('/products')}
              >
                Discard Changes
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
