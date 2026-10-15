import { SortHead, useSort } from '../components/SortHeader';
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { productAPI } from '../services/api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Ban, ArrowLeft, CheckCircle2, XCircle, Store, Tag, FileText, Layers, AlertCircle, Sparkles, Star, Clock, Package, Ruler, Search as SearchIcon, ShieldCheck } from 'lucide-react';
import { Skeleton } from '../components/ui/skeleton';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { getImageUrl as resolveImageUrl } from '../utils/imageHelper';

/** Variants of a product, with sortable headers. A component of its own so the sort state lives with the table. */
function VariantsTable({ variants }: { variants: any[] }) {
  const { rows, sort, toggle } = useSort(variants, {
    option: (v: any) => Object.values(v.optionValues || {}).join(' / '),
    sku: (v: any) => v.sku,
    price: (v: any) => v.price,
    stock: (v: any) => v.stock,
  }, { price: 'desc', stock: 'desc' });
  const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const th = 'font-medium px-3 py-2';
  return (
    <div className="rounded-lg border overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <SortHead plain label="Option" sortKey="option" sort={sort} onSort={toggle} className={`text-left ${th}`} />
            <SortHead plain label="SKU" sortKey="sku" sort={sort} onSort={toggle} className={`text-left ${th}`} />
            <SortHead plain label="Price" sortKey="price" sort={sort} onSort={toggle} align="right" className={th} />
            <SortHead plain label="Stock" sortKey="stock" sort={sort} onSort={toggle} align="right" className={th} />
          </tr>
        </thead>
        <tbody>
          {rows.map((v: any) => (
            <tr key={v._id || v.sku} className="border-t">
              <td className="px-3 py-2">{Object.values(v.optionValues || {}).join(' / ')}</td>
              <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(v.price)}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${v.stock === 0 ? 'text-rose-600' : ''}`}>{v.stock}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<string | null>(null);
  const [editorsNoteDraft, setEditorsNoteDraft] = useState('');
  const [savingMerchandising, setSavingMerchandising] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        if (!id) return;
        const response = await productAPI.getById(id);
        const data = response.data.data;
        setProduct(data);
        setEditorsNoteDraft(data.editorsNote || '');
        if (data.images && data.images.length > 0) {
          setActiveImage(data.images[0]);
        }
      } catch (error) {
        console.error('Failed to fetch product details', error);
        toast.error('Failed to load product details');
      } finally {
        setLoading(false);
      }
    };
    fetchProduct();
  }, [id]);

  // Reject / block need a reason the seller will see
  const [decision, setDecision] = useState<'rejected' | 'blocked' | null>(null);
  const [reason, setReason] = useState('');

  const handleUpdateStatus = async (status: string, why?: string) => {
    try {
      if (!id) return;
      await productAPI.updateStatus(id, status, why);
      const needsReason = status === 'rejected' || status === 'blocked';
      setProduct((prev: any) => ({ ...prev, status, rejectionReason: needsReason ? why : undefined, reviewedAt: new Date().toISOString() }));
      setDecision(null);
      setReason('');
      toast.success(`Product ${status} successfully`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update product status');
    }
  };

  const handleToggleFeatured = async (isFeatured: boolean) => {
    try {
      if (!id) return;
      const response = await productAPI.update(id, { isFeatured });
      setProduct((prev: any) => ({ ...prev, ...response.data.data, seller: prev.seller, brand: prev.brand }));
      toast.success(isFeatured ? 'Marked as featured' : 'Removed from featured');
    } catch (error) {
      toast.error('Failed to update featured status');
    }
  };

  const handleToggleEditorsPick = async (isEditorsPick: boolean) => {
    try {
      if (!id) return;
      const response = await productAPI.update(id, { isEditorsPick });
      setProduct((prev: any) => ({ ...prev, ...response.data.data, seller: prev.seller, brand: prev.brand }));
      toast.success(isEditorsPick ? "Marked as an Editor's Pick" : "Removed from Editor's Picks");
    } catch (error) {
      toast.error("Failed to update Editor's Pick status");
    }
  };

  const handleSaveEditorsNote = async () => {
    try {
      if (!id) return;
      setSavingMerchandising(true);
      const response = await productAPI.update(id, { editorsNote: editorsNoteDraft });
      setProduct((prev: any) => ({ ...prev, ...response.data.data, seller: prev.seller, brand: prev.brand }));
      toast.success('Note saved');
    } catch (error) {
      toast.error('Failed to save note');
    } finally {
      setSavingMerchandising(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="aspect-square w-full rounded-xl" />
          <Skeleton className="lg:col-span-2 h-[480px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <AlertCircle className="h-12 w-12 text-rose-500" />
        <p className="text-lg font-semibold">Product not found</p>
        <Button onClick={() => navigate('/products')}>Go Back</Button>
      </div>
    );
  }

  const getImageUrl = (img: string | null) => {
    if (!img) return '';
    return resolveImageUrl(img);
  };

  const status = product.status as 'pending' | 'approved' | 'rejected' | 'blocked';
  const STATUS_STYLE: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 ring-amber-200',
    approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
    blocked: 'bg-slate-100 text-slate-700 ring-slate-300',
  };
  const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const hasVariants = product.variants?.length > 0;
  const margin = product.cost > 0 && product.price > 0 ? Math.round(((product.price - product.cost) / product.price) * 100) : null;
  const discount = product.compareAtPrice > product.price ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;

  const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="space-y-1">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="font-medium">{children}</div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Sticky header: the decision buttons stay reachable however long the page is */}
      <div className="sticky top-14 z-20 -mx-6 -mt-6 px-6 py-3 bg-background/90 backdrop-blur border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="outline" size="icon" onClick={() => navigate('/products')} className="h-9 w-9 shrink-0" aria-label="Back to products">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold truncate">{product.title}</h1>
              <span className={`shrink-0 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset capitalize ${STATUS_STYLE[status]}`}>
                {status === 'approved' ? 'Live' : status}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {product.brand?.name || 'No brand'} · {product.sku}
            </p>
          </div>
        </div>

        <div className="flex gap-2 shrink-0">
          {status !== 'approved' && (
            <Button onClick={() => handleUpdateStatus('approved')} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <CheckCircle2 className="h-4 w-4 mr-2" />
              {status === 'blocked' ? 'Unblock & approve' : 'Approve'}
            </Button>
          )}
          {status === 'pending' && (
            <Button onClick={() => setDecision('rejected')} variant="outline" className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800">
              <XCircle className="h-4 w-4 mr-2" />
              Reject
            </Button>
          )}
          {status === 'approved' && (
            <Button onClick={() => setDecision('blocked')} variant="outline" className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800">
              <Ban className="h-4 w-4 mr-2" />
              Block
            </Button>
          )}
        </div>
      </div>

      {decision && (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold">
              {decision === 'blocked' ? 'Block' : 'Reject'} this product — the seller will see your reason
            </p>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              autoFocus
              placeholder="e.g. Images don't match the product description"
            />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => { setDecision(null); setReason(''); }}>Cancel</Button>
              <Button variant="destructive" disabled={!reason.trim()} onClick={() => handleUpdateStatus(decision, reason.trim())}>
                Confirm {decision === 'blocked' ? 'block' : 'rejection'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {product.rejectionReason && (status === 'rejected' || status === 'blocked') && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="font-medium text-rose-900">{status === 'blocked' ? 'Blocked' : 'Rejected'}{product.reviewedAt ? ` on ${fmt(product.reviewedAt)}` : ''}</p>
            <p className="text-rose-800 mt-0.5">{product.rejectionReason}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: media + seller */}
        <div className="space-y-4 lg:sticky lg:top-36">
          <div className="rounded-xl border bg-muted overflow-hidden aspect-square">
            {activeImage ? (
              <img
                src={getImageUrl(activeImage)}
                alt={product.title}
                onClick={() => setSelectedPreview(activeImage)}
                className="h-full w-full object-cover cursor-zoom-in"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Package className="h-10 w-10" />
                <span className="text-sm">No images uploaded</span>
              </div>
            )}
          </div>
          {product.images?.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {product.images.map((img: string) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setActiveImage(img)}
                  className={`aspect-square rounded-lg overflow-hidden border bg-muted transition-all ${
                    activeImage === img ? 'ring-2 ring-primary' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={getImageUrl(img)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <Card className="gap-1">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><Store className="h-4 w-4 text-muted-foreground" />Seller</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2 space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center font-semibold">
                  {(product.seller?.businessName || product.seller?.name || 'S').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{product.seller?.businessName || product.seller?.name || 'Independent seller'}</p>
                  <p className="text-xs text-muted-foreground truncate">{product.seller?.email}</p>
                </div>
              </div>
              {product.brand && (
                <div className="flex items-center justify-between text-xs border-t pt-3">
                  <span className="text-muted-foreground">Brand · {product.brand.name}</span>
                  <span className={`inline-flex items-center gap-1 ${product.brand.verificationStatus === 'verified' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {product.brand.verificationStatus === 'verified' ? 'Verified' : product.brand.verificationStatus}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: details */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6 space-y-6">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Badge variant="outline" className="gap-1.5"><Tag className="h-3 w-3" />{product.brand?.name || 'No brand'}</Badge>
                  <Badge variant="outline" className="gap-1.5"><Layers className="h-3 w-3" />{product.category}{product.subcategory ? ` › ${product.subcategory}` : ''}</Badge>
                </div>
                <h2 className="text-2xl font-semibold tracking-tight">{product.title}</h2>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{product.shortDescription}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 py-5 border-y">
                <Fact label={hasVariants ? 'Price from' : 'Price'}>
                  <span className="text-xl font-semibold tabular-nums">{money(product.price)}</span>
                  {discount > 0 && <span className="ml-2 text-xs text-emerald-600">{discount}% off</span>}
                </Fact>
                <Fact label="MRP">
                  <span className="tabular-nums">{product.compareAtPrice > 0 ? money(product.compareAtPrice) : '—'}</span>
                </Fact>
                <Fact label="Seller cost">
                  <span className="tabular-nums">{product.cost > 0 ? money(product.cost) : '—'}</span>
                  {margin !== null && <span className="ml-2 text-xs text-muted-foreground">{margin}% margin</span>}
                </Fact>
                <Fact label="Stock">
                  <span className={`text-xl font-semibold tabular-nums ${product.stock <= (product.lowStockThreshold ?? 10) ? 'text-rose-600' : ''}`}>{product.stock}</span>
                  <span className="ml-1 text-xs text-muted-foreground">units</span>
                </Fact>
              </div>

              {hasVariants && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Layers className="h-4 w-4 text-muted-foreground" />Variants ({product.variants.length})</h3>
                  <VariantsTable variants={product.variants} />
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-sm font-semibold flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" />Description</h3>
                {/* Plain text on purpose: sellers type this, so it must never be injected as HTML into an admin session */}
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground rounded-lg border bg-muted/20 p-4">{product.longDescription}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-1">
                <Fact label="SKU"><span className="font-mono text-sm">{product.sku}</span></Fact>
                <Fact label="Weight">
                  <span className="inline-flex items-center gap-1.5"><Ruler className="h-3.5 w-3.5 text-muted-foreground" />{product.weight ? `${product.weight} ${product.weightUnit}` : '—'}</span>
                </Fact>
                <Fact label="Low-stock alert">{product.lowStockThreshold ?? 10} units</Fact>
                <Fact label="Dispatch within">
                  {product.dispatchTimeDays == null ? 'Seller default' : product.dispatchTimeDays === 0 ? 'Same day' : `${product.dispatchTimeDays} day${product.dispatchTimeDays === 1 ? '' : 's'}`}
                </Fact>
                <Fact label="Return window">
                  {product.returnWindowDays == null ? 'Seller default' : product.returnWindowDays === 0 ? 'Not returnable' : `${product.returnWindowDays} days`}
                </Fact>
              </div>

              {(product.metaTitle || product.metaDescription) && (
                <div className="rounded-lg border p-4 space-y-1">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><SearchIcon className="h-3.5 w-3.5" />Search listing</p>
                  {product.metaTitle && <p className="text-sm font-medium text-blue-700">{product.metaTitle}</p>}
                  {product.metaDescription && <p className="text-xs text-muted-foreground">{product.metaDescription}</p>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="gap-1">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" />Review history</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <Fact label="Submitted">{fmt(product.createdAt)}</Fact>
              <Fact label="Last edited">{fmt(product.updatedAt)}</Fact>
              <Fact label="Last decision">{product.reviewedAt ? fmt(product.reviewedAt) : 'Not reviewed yet'}</Fact>
            </CardContent>
          </Card>

          <Card className="gap-1">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-600" />Merchandising</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2 space-y-5">
              {status !== 'approved' && (
                <p className="text-xs text-muted-foreground rounded-lg bg-muted/40 p-3">
                  Featuring only takes effect once the product is live.
                </p>
              )}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="featured-toggle" className="cursor-pointer flex items-center gap-2">
                    <Star className="h-4 w-4 text-blue-600" /> Featured
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">Eligible for "Featured picks" homepage collections</p>
                </div>
                <Switch id="featured-toggle" checked={!!product.isFeatured} onCheckedChange={handleToggleFeatured} />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="editors-pick-toggle" className="cursor-pointer flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-600" /> Editor's Pick
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">Shows a "Why We Like It" note on the product page</p>
                </div>
                <Switch id="editors-pick-toggle" checked={!!product.isEditorsPick} onCheckedChange={handleToggleEditorsPick} />
              </div>

              {product.isEditorsPick && (
                <div className="space-y-2">
                  <Label htmlFor="editors-note">Why we like it (shown to customers)</Label>
                  <Textarea
                    id="editors-note"
                    value={editorsNoteDraft}
                    onChange={(e) => setEditorsNoteDraft(e.target.value)}
                    placeholder="e.g. Selected because it combines simple design with locally produced materials."
                    className="min-h-[90px]"
                    maxLength={500}
                  />
                  <div className="flex justify-end">
                    <Button type="button" size="sm" onClick={handleSaveEditorsNote} disabled={savingMerchandising || editorsNoteDraft === (product.editorsNote || '')}>
                      {savingMerchandising ? 'Saving...' : 'Save Note'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Image preview */}
      {selectedPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setSelectedPreview(null)}
        >
          <div className="relative max-w-5xl w-full max-h-[90vh] flex items-center justify-center">
            <Button
              variant="ghost"
              size="icon"
              className="absolute -top-12 right-0 text-white hover:bg-white/10 hover:text-white h-10 w-10"
              onClick={(e) => { e.stopPropagation(); setSelectedPreview(null); }}
              aria-label="Close preview"
            >
              <XCircle className="h-8 w-8" />
            </Button>
            <img
              src={getImageUrl(selectedPreview)}
              alt="Preview"
              className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
