import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchMyBrand, saveMyBrand } from '../store/slices/brandSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Award, Loader2, Plus, X, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import type { SocialLink } from '../types/brand';

const STATUS_BANNER: Record<string, { icon: React.ReactNode; cls: string; title: string; body: string }> = {
  pending: {
    icon: <Clock className="h-5 w-5" />,
    cls: 'bg-[var(--warning)]/5 border-[var(--warning)]/25 text-[var(--warning)]',
    title: 'Waiting for admin review',
    body: "You'll be notified once an admin verifies your brand. You can keep editing details until then.",
  },
  under_review: {
    icon: <Clock className="h-5 w-5" />,
    cls: 'bg-[var(--info)]/5 border-[var(--info)]/25 text-[var(--info)]',
    title: 'Back in review',
    body: 'A profile change reopened verification. Products already listed are unaffected, but new listings need the re-review to finish first.',
  },
  verified: {
    icon: <CheckCircle2 className="h-5 w-5" />,
    cls: 'bg-[var(--success)]/5 border-[var(--success)]/25 text-[var(--success)]',
    title: 'Verified',
    body: 'Your brand is live. Note: editing these details will send it back for re-review.',
  },
  rejected: {
    icon: <AlertTriangle className="h-5 w-5" />,
    cls: 'bg-[var(--destructive)]/5 border-[var(--destructive)]/25 text-[var(--destructive)]',
    title: 'Verification rejected',
    body: 'Update the details below and save again to resubmit for review.',
  },
};

export function BrandProfile() {
  const dispatch = useDispatch<AppDispatch>();
  const { brand, loading, saving, loaded } = useSelector((state: RootState) => state.sellerBrand);

  const [form, setForm] = React.useState({
    name: '',
    logo: '',
    description: '',
    story: '',
    category: '',
    website: '',
  });
  const [socialLinks, setSocialLinks] = React.useState<SocialLink[]>([]);

  React.useEffect(() => {
    dispatch(fetchMyBrand());
  }, [dispatch]);

  React.useEffect(() => {
    if (brand) {
      setForm({
        name: brand.name || '',
        logo: brand.logo || '',
        description: brand.description || '',
        story: brand.story || '',
        category: brand.category || '',
        website: brand.website || '',
      });
      setSocialLinks(brand.socialLinks || []);
    }
  }, [brand]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dispatch(
        saveMyBrand({
          ...form,
          socialLinks: socialLinks.filter((l) => l.platform.trim() && l.url.trim()),
        }),
      ).unwrap();
      toast.success(brand ? 'Brand profile updated' : 'Brand profile created — submitted for admin review');
    } catch (error: any) {
      toast.error(error?.message || 'Failed to save brand profile');
    }
  };

  if (loading && !loaded) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" />
      </div>
    );
  }

  const banner = brand ? STATUS_BANNER[brand.verificationStatus] : null;

  return (
    <div className="max-w-3xl space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Brand Profile</h1>
        <p className="text-sm text-muted-foreground">
          This is the brand customers see on your storefront page. It's reviewed separately from your seller
          KYC, and products can't go live until it's verified.
        </p>
      </div>

      {banner && (
        <div className={`flex items-start gap-3 rounded-xl border p-4 ${banner.cls}`}>
          {banner.icon}
          <div>
            <p className="font-semibold text-sm">{banner.title}</p>
            <p className="text-sm mt-0.5">{banner.body}</p>
            {brand?.verificationStatus === 'rejected' && brand.rejectionReason && (
              <p className="text-sm mt-1 font-medium">Reason: {brand.rejectionReason}</p>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="border-border shadow-sm">
          <CardHeader className="border-b border-border bg-secondary/50">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--info)]" />
              Brand Identity
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Brand Name *</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Dupers Apparel"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Input
                  id="category"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="e.g. Fashion, Home & Living"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="logo">Logo URL</Label>
                <Input
                  id="logo"
                  value={form.logo}
                  onChange={(e) => setForm({ ...form, logo: e.target.value })}
                  placeholder="https://example.com/logo.png"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="website">Website</Label>
                <Input
                  id="website"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://yourbrand.com"
                />
              </div>
            </div>

            {form.logo && (
              <img
                src={form.logo}
                alt="Logo preview"
                className="h-16 w-16 rounded-lg object-cover border border-border"
                onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
              />
            )}

            <div className="space-y-2">
              <Label htmlFor="description">Short Description *</Label>
              <Textarea
                id="description"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="One or two lines shown on brand cards and search results."
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="story">Brand Story</Label>
              <Textarea
                id="story"
                rows={5}
                value={form.story}
                onChange={(e) => setForm({ ...form, story: e.target.value })}
                placeholder="The longer story shown on your brand storefront page — who you are, what you make, why it matters."
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="border-b border-border bg-secondary/50">
            <CardTitle className="text-base font-semibold">Social Links</CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-3">
            {socialLinks.map((link, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input
                  className="w-36"
                  value={link.platform}
                  onChange={(e) => {
                    const next = [...socialLinks];
                    next[i] = { ...next[i], platform: e.target.value };
                    setSocialLinks(next);
                  }}
                  placeholder="Instagram"
                />
                <Input
                  value={link.url}
                  onChange={(e) => {
                    const next = [...socialLinks];
                    next[i] = { ...next[i], url: e.target.value };
                    setSocialLinks(next);
                  }}
                  placeholder="https://instagram.com/yourbrand"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSocialLinks(socialLinks.filter((_, idx) => idx !== i))}
                >
                  <X className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSocialLinks([...socialLinks, { platform: '', url: '' }])}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Add link
            </Button>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving} className="py-6 px-8 rounded-xl">
          {saving ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Saving...
            </span>
          ) : brand ? (
            'Save Changes'
          ) : (
            'Create Brand Profile'
          )}
        </Button>
      </form>
    </div>
  );
}
