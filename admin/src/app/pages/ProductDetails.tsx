import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { productAPI } from '../services/api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { ArrowLeft, CheckCircle2, XCircle, Store, Box, Tag, FileText, IndianRupee, Layers, AlertCircle, Loader2, Sparkles, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { getImageUrl as resolveImageUrl } from '../utils/imageHelper';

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

  const handleUpdateStatus = async (status: string) => {
    try {
      if (!id) return;
      await productAPI.updateStatus(id, status);
      setProduct({ ...product, status });
      toast.success(`Product ${status} successfully`);
    } catch (error) {
      toast.error('Failed to update product status');
    }
  };

  const handleToggleFeatured = async (isFeatured: boolean) => {
    try {
      if (!id) return;
      const response = await productAPI.update(id, { isFeatured });
      setProduct(response.data.data);
      toast.success(isFeatured ? 'Marked as featured' : 'Removed from featured');
    } catch (error) {
      toast.error('Failed to update featured status');
    }
  };

  const handleToggleEditorsPick = async (isEditorsPick: boolean) => {
    try {
      if (!id) return;
      const response = await productAPI.update(id, { isEditorsPick });
      setProduct(response.data.data);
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
      setProduct(response.data.data);
      toast.success('Note saved');
    } catch (error) {
      toast.error('Failed to save note');
    } finally {
      setSavingMerchandising(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-gray-500">Loading product details...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <AlertCircle className="h-12 w-12 text-red-500" />
        <p className="text-lg font-semibold text-gray-900">Product not found</p>
        <Button onClick={() => navigate('/products')}>Go Back</Button>
      </div>
    );
  }

  const getImageUrl = (img: string | null) => {
    if (!img) return 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&h=600&fit=crop';
    return resolveImageUrl(img);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate('/products')}
            className="h-10 w-10 rounded-xl border-gray-200"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Product Details</h1>
            <p className="text-sm text-gray-500 mt-1">Review and manage product information.</p>
          </div>
        </div>

        {product.status === 'pending' && (
          <div className="flex gap-3">
            <Button
              onClick={() => handleUpdateStatus('approved')}
              className="bg-green-600 hover:bg-green-700 text-white font-semibold"
            >
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Approve Product
            </Button>
            <Button
              onClick={() => handleUpdateStatus('rejected')}
              variant="destructive"
              className="font-semibold"
            >
              <XCircle className="h-4 w-4 mr-2" />
              Reject Product
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-gray-200 shadow-sm overflow-hidden">
            <CardContent className="p-2">
              <img
                src={getImageUrl(activeImage)}
                alt={product.title}
                onClick={() => setSelectedPreview(activeImage)}
                className="w-full h-auto object-cover rounded-lg aspect-square cursor-zoom-in hover:opacity-95 transition-all"
              />
            </CardContent>
          </Card>

          <div className="grid grid-cols-4 gap-3">
            {product.images?.map((img: string, i: number) => (
              <Card
                key={i}
                className={`p-1 border-gray-200 shadow-sm overflow-hidden aspect-square cursor-pointer transition-all hover:ring-2 hover:ring-blue-500 ${activeImage === img ? 'ring-2 ring-blue-600 shadow-md' : ''}`}
                onClick={() => setActiveImage(img)}
              >
                <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover rounded-md" />
              </Card>
            ))}
          </div>

          <Card className="border-gray-200 shadow-sm overflow-hidden">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-4">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Store className="h-4 w-4 text-blue-600" />
                Seller Information
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 font-bold text-lg">
                  {product.seller?.businessName?.charAt(0) || 'S'}
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">{product.seller?.businessName || 'Independent Seller'}</h3>
                  <p className="text-xs text-gray-500">{product.seller?.email}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card className="border-gray-200 shadow-sm">
            <CardContent className="p-8">
              <div className="mb-8">
                <Badge variant={
                  product.status === 'approved' ? 'default' :
                    product.status === 'rejected' ? 'destructive' : 'secondary'
                } className="mb-4 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  {product.status}
                </Badge>
                <h2 className="text-3xl font-bold text-gray-900 tracking-tight leading-tight">{product.title}</h2>
                <div className="flex items-center gap-3 mt-3">
                  <Badge variant="outline" className="text-blue-600 border-blue-100 bg-blue-50/50">
                    <Tag className="h-3 w-3 mr-1.5" />
                    {product.brand?.name || 'No brand'}
                  </Badge>
                  <Badge variant="outline" className="text-gray-600 border-gray-100 bg-gray-50/50">
                    <Layers className="h-3 w-3 mr-1.5" />
                    {product.category}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 py-8 border-y border-gray-100">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Price</p>
                  <div className="flex items-center gap-1 font-bold text-gray-900 text-2xl">
                    <IndianRupee className="h-5 w-5" />
                    {product.price.toLocaleString()}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</p>
                  <p className="text-lg font-mono font-semibold text-gray-900">{product.sku}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Inventory</p>
                  <div className="flex items-center gap-2">
                    <Box className={`h-5 w-5 ${product.stock < 10 ? 'text-red-500' : 'text-green-500'}`} />
                    <p className={`text-2xl font-bold ${product.stock < 10 ? 'text-red-600' : 'text-gray-900'}`}>{product.stock}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-8 mt-8">
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-blue-600" />
                    Quick Summary
                  </h3>
                  <p className="text-gray-600 text-sm leading-relaxed">{product.shortDescription}</p>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    Product Specifications
                  </h3>
                  <div className="prose prose-sm max-w-none text-gray-600 border border-gray-100 rounded-xl p-6 bg-gray-50/30" dangerouslySetInnerHTML={{ __html: product.longDescription }} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-4">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-600" />
                Merchandising
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="featured-toggle" className="cursor-pointer flex items-center gap-2">
                    <Star className="h-4 w-4 text-blue-600" /> Featured
                  </Label>
                  <p className="text-xs text-gray-500 mt-0.5">Eligible for "Featured picks" homepage collections</p>
                </div>
                <Switch
                  id="featured-toggle"
                  checked={!!product.isFeatured}
                  onCheckedChange={handleToggleFeatured}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="editors-pick-toggle" className="cursor-pointer flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-600" /> Editor's Pick
                  </Label>
                  <p className="text-xs text-gray-500 mt-0.5">Shows a "Why We Like It" note on the product page</p>
                </div>
                <Switch
                  id="editors-pick-toggle"
                  checked={!!product.isEditorsPick}
                  onCheckedChange={handleToggleEditorsPick}
                />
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
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveEditorsNote}
                      disabled={savingMerchandising || editorsNoteDraft === (product.editorsNote || '')}
                    >
                      {savingMerchandising ? 'Saving...' : 'Save Note'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Image Preview Modal */}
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
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPreview(null);
              }}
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
