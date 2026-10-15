import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Award, Check, CheckCircle2, Circle, Clock, FileText, ImagePlus, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { deleteBrandDocument, fetchMyBrands, saveBrand, submitBrand, uploadBrandDocument, uploadBrandLogo } from '../store/slices/brandSlice';
import type { Brand, BrandType, SocialLink, TrademarkStatus } from '../types/brand';
import { getImageUrl } from '../utils/imageHelper';
import { fileUrl } from '../utils/onboardingUtils';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Checkbox } from '../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';

// Module-level on purpose: defined inside the page they'd remount (and lose focus) on every keystroke.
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
const Req = () => <span className="text-[var(--destructive)]" aria-hidden> *</span>;
const FieldError = ({ message }: { message?: string }) => (message ? <p role="alert" className="text-xs text-[var(--destructive)] mt-1">{message}</p> : null);

const TYPES: { value: BrandType; title: string; body: string }[] = [
  { value: 'owner', title: 'I own this brand', body: 'You or your company created the brand, and it is yours (or you have applied to register it).' },
  { value: 'private_label', title: 'My own private label', body: 'You sell products under your own label that a manufacturer makes for you.' },
  { value: 'authorised_reseller', title: 'I am an authorised seller', body: "You sell another company's brand with their permission, as a distributor or reseller." },
];

const STATUS_BANNER: Record<string, { icon: React.ReactNode; cls: string; title: string; body: string }> = {
  draft: { icon: <Clock className="h-5 w-5" />, cls: 'bg-secondary/50 border-border', title: 'Draft', body: 'Fill in the details, then submit it for admin review. Nothing is visible to customers until it is verified.' },
  pending: { icon: <Clock className="h-5 w-5" />, cls: 'bg-[var(--warning)]/5 border-[var(--warning)]/25 text-[var(--warning)]', title: 'Waiting for admin review', body: "You'll be notified when an admin decides. You can still fix details while you wait." },
  under_review: { icon: <Clock className="h-5 w-5" />, cls: 'bg-[var(--info)]/5 border-[var(--info)]/25 text-[var(--info)]', title: 'Back in review', body: 'A change to the brand identity or its proof reopened verification. Products already listed are unaffected, but new listings wait for the re-review.' },
  verified: { icon: <CheckCircle2 className="h-5 w-5" />, cls: 'bg-[var(--success)]/5 border-[var(--success)]/25 text-[var(--success)]', title: 'Verified', body: 'Changing the name, brand type, owner, trademark or authorisation sends it back for review. Other edits apply straight away.' },
  rejected: { icon: <AlertTriangle className="h-5 w-5" />, cls: 'bg-[var(--destructive)]/5 border-[var(--destructive)]/25 text-[var(--destructive)]', title: 'Rejected', body: 'Fix what the reviewer pointed out, then submit again.' },
};

const dateValue = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');

/** One uploaded file: a link to what is there, with replace / remove. */
function DocField({ label, required, hint, url, accept, busy, disabled, onPick, onRemove, error }: {
  label: string; required?: boolean; hint?: string; url?: string; accept: string; busy: boolean; disabled?: boolean;
  onPick: (file: File) => void; onRemove?: () => void; error?: string;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Label>{label}{required && <Req />}</Label>
      <div className={`flex items-center gap-3 rounded-lg border p-3 ${error ? 'border-[var(--destructive)]' : ''}`}>
        <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
        <div className="min-w-0 flex-1 text-sm">
          {url ? <a href={fileUrl(url)} target="_blank" rel="noreferrer" className="font-medium text-[var(--info)] hover:underline">View uploaded file</a> : <span className="text-muted-foreground">No file yet. PDF, JPG or PNG up to 5 MB.</span>}
        </div>
        <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
        <Button type="button" variant="outline" size="sm" className="gap-1.5 shrink-0" disabled={busy || disabled} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{url ? 'Replace' : 'Upload'}
        </Button>
        {url && onRemove && <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${label}`} disabled={busy || disabled} onClick={onRemove}><Trash2 className="h-4 w-4 text-[var(--destructive)]" /></Button>}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError message={error} />
    </div>
  );
}

export function BrandEditor() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const backTo = search.get('from') === 'onboarding' ? '/onboarding?step=brands' : '/brand';
  const dispatch = useDispatch<AppDispatch>();
  const { brands, loaded, saving } = useSelector((s: RootState) => s.sellerBrand);
  const [id, setId] = React.useState<string | undefined>(routeId);
  const brand: Brand | undefined = brands.find((b) => b._id === id);

  const [form, setForm] = React.useState({
    name: '', category: '', description: '', story: '', website: '', country: 'India', brandType: '' as BrandType | '', legalOwnerName: '',
    tmStatus: '' as TrademarkStatus | '', tmNumber: '', tmClass: '', tmFiledOn: '', tmValidUntil: '', authValidUntil: '', contactEmail: '', contactPhone: '', declaration: false,
  });
  const [links, setLinks] = React.useState<SocialLink[]>([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [attempted, setAttempted] = React.useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  React.useEffect(() => { if (!loaded) dispatch(fetchMyBrands()); }, [dispatch, loaded]);

  // Fill the form from the stored brand once it is known (and again if another brand is opened)
  React.useEffect(() => {
    if (!brand) return;
    setForm({
      name: brand.name || '', category: brand.category || '', description: brand.description || '', story: brand.story || '', website: brand.website || '', country: brand.country || 'India',
      brandType: brand.brandType || '', legalOwnerName: brand.legalOwnerName || '',
      tmStatus: brand.trademark?.status || '', tmNumber: brand.trademark?.number || '', tmClass: brand.trademark?.classNumber ? String(brand.trademark.classNumber) : '',
      tmFiledOn: dateValue(brand.trademark?.filedOn), tmValidUntil: dateValue(brand.trademark?.validUntil), authValidUntil: dateValue(brand.authorisation?.validUntil),
      contactEmail: brand.contact?.email || '', contactPhone: brand.contact?.phone || '', declaration: !!brand.declaration?.acceptedAt,
    });
    setLinks(brand.socialLinks || []);
    // Only when a different brand is shown, never on every save (that would overwrite what is being typed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brand?._id]);

  const status = brand?.verificationStatus || 'draft';
  const banner = STATUS_BANNER[status];
  const isReseller = form.brandType === 'authorised_reseller';
  const showTrademark = form.brandType === 'owner' || form.brandType === 'private_label';
  const trademarkRequired = form.brandType === 'owner';
  const missing = brand?.missing || [];
  const missingFor = (field: string) => missing.find((m) => m.field === field)?.message;
  const err = (field: string) => (attempted ? missingFor(field) : undefined);

  const payload = () => ({
    name: form.name.trim(), category: form.category, description: form.description, story: form.story, website: form.website, country: form.country,
    socialLinks: links.filter((l) => l.platform.trim() && l.url.trim()),
    ...(form.brandType ? { brandType: form.brandType } : {}),
    legalOwnerName: form.legalOwnerName,
    trademark: { status: form.tmStatus || undefined, number: form.tmNumber, classNumber: form.tmClass, filedOn: form.tmFiledOn, validUntil: form.tmValidUntil },
    authorisation: { validUntil: form.authValidUntil },
    contact: { email: form.contactEmail, phone: form.contactPhone },
    declaration: form.declaration,
  });

  /** Saves what is on screen, creating the brand first if it is new. Resolves to the brand id, or null if it could not be saved. */
  const save = async (quiet = false): Promise<string | null> => {
    if (!form.name.trim()) { toast.error('Give the brand a name first'); return null; }
    try {
      const saved = await dispatch(saveBrand({ id, data: payload() as any })).unwrap();
      if (!id) { setId(saved._id); navigate(`/brand/${saved._id}${search.get('from') ? `?from=${search.get('from')}` : ''}`, { replace: true }); }
      if (!quiet) toast.success(id ? 'Saved' : 'Draft saved. You can now upload documents');
      return saved._id;
    } catch (e: any) {
      toast.error(e?.message || 'Could not save the brand');
      return null;
    }
  };

  const withBrand = async (key: string, fn: (brandId: string) => Promise<unknown>) => {
    setBusy(key);
    try {
      const brandId = id || (await save(true));
      if (!brandId) return;
      await fn(brandId);
    } catch (e: any) {
      toast.error(e?.message || 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };
  const tooBig = (f: File) => (f.size > 5 * 1024 * 1024 ? (toast.error('That file is over 5 MB'), true) : false);
  const uploadDoc = (type: string, key = type) => (file: File) => { if (!tooBig(file)) withBrand(key, (bid) => dispatch(uploadBrandDocument({ id: bid, type, file })).unwrap()); };
  const removeDoc = (type: string, file?: string) => withBrand(`rm-${type}`, (bid) => dispatch(deleteBrandDocument({ id: bid, type, file })).unwrap());
  const logoInput = React.useRef<HTMLInputElement>(null);
  const photoInput = React.useRef<HTMLInputElement>(null);

  const submit = async () => {
    setAttempted(true);
    const brandId = await save(true);
    if (!brandId) return;
    try {
      await dispatch(submitBrand(brandId)).unwrap();
      toast.success('Sent to admin for review');
      navigate(backTo);
    } catch (e: any) {
      toast.error(e?.message || 'It is not ready to submit yet');
    }
  };

  if (!loaded && routeId) return <div className="flex items-center justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" /></div>;
  if (routeId && loaded && !brand) {
    return (
      <div className="max-w-xl py-16 text-center space-y-3">
        <p className="font-medium">We couldn't find that brand.</p>
        <Button variant="outline" onClick={() => navigate('/brand')}>Back to brands</Button>
      </div>
    );
  }

  const canSubmit = status === 'draft' || status === 'rejected';
  const checklist = brand ? missing : [];
  const docUrl = (u?: string) => u;

  return (
    <div className="max-w-5xl space-y-6 pb-24 lg:pb-12">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-3"><ArrowLeft className="h-4 w-4" />Brands</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{brand ? brand.name : 'Add a brand'}</h1>
        <p className="text-sm text-muted-foreground mt-1">Tell us who owns the brand and show proof, so customers can trust what they buy. We check every brand before products go live under it.</p>
      </div>

      {banner && (
        <div className={`flex items-start gap-3 rounded-xl border p-4 ${banner.cls}`}>
          {banner.icon}
          <div className="text-sm">
            <p className="font-semibold">{brand ? banner.title : STATUS_BANNER.draft.title}</p>
            <p className="mt-0.5">{brand ? banner.body : STATUS_BANNER.draft.body}</p>
            {status === 'rejected' && brand?.rejectionReason && <p className="mt-1 font-medium">Reason: {brand.rejectionReason}</p>}
            {brand?.blockReason && status === 'verified' && <p className="mt-1 font-medium text-[var(--destructive)]">{brand.blockReason}.</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <Section title="Brand identity">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="be-name">Brand name<Req /></Label>
                <Input id="be-name" value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Terra Loom" aria-invalid={attempted && !form.name.trim()} />
                <FieldError message={attempted && !form.name.trim() ? 'Give the brand a name' : undefined} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="be-category">Category</Label>
                <Input id="be-category" value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Home & Living" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Logo<Req /></Label>
              <div className={`flex items-center gap-4 rounded-lg border p-3 ${err('logo') ? 'border-[var(--destructive)]' : ''}`}>
                {brand?.logo ? <img src={getImageUrl(brand.logo)} alt="Logo" className="h-16 w-16 rounded-lg object-cover border" /> : <div className="h-16 w-16 rounded-lg bg-secondary border flex items-center justify-center text-muted-foreground"><Award className="h-6 w-6" /></div>}
                <div className="flex-1 text-sm text-muted-foreground">A clear square image works best. This is public: customers see it on your brand page.</div>
                <input ref={logoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f && !tooBig(f)) withBrand('logo', (bid) => dispatch(uploadBrandLogo({ id: bid, file: f })).unwrap()); }} />
                <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={busy === 'logo'} onClick={() => logoInput.current?.click()}>
                  {busy === 'logo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}{brand?.logo ? 'Replace' : 'Upload'}
                </Button>
              </div>
              <FieldError message={err('logo')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="be-desc">Short description<Req /></Label>
              <Textarea id="be-desc" rows={2} maxLength={400} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="One or two lines shown on brand cards and search results." aria-invalid={!!err('description')} />
              <FieldError message={err('description')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="be-story">Brand story</Label>
              <Textarea id="be-story" rows={4} value={form.story} onChange={(e) => set({ story: e.target.value })} placeholder="Who you are, what you make, why it matters. Shown on the brand's page." />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="be-web">Website</Label>
                <Input id="be-web" value={form.website} onChange={(e) => set({ website: e.target.value })} placeholder="https://yourbrand.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="be-country">Country the brand is from</Label>
                <Input id="be-country" value={form.country} onChange={(e) => set({ country: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Social links</Label>
              {links.map((link, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input className="w-32" value={link.platform} onChange={(e) => setLinks(links.map((l, idx) => (idx === i ? { ...l, platform: e.target.value } : l)))} placeholder="Instagram" aria-label="Platform" />
                  <Input value={link.url} onChange={(e) => setLinks(links.map((l, idx) => (idx === i ? { ...l, url: e.target.value } : l)))} placeholder="https://instagram.com/yourbrand" aria-label="Link" />
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove link" onClick={() => setLinks(links.filter((_, idx) => idx !== i))}><X className="h-4 w-4 text-muted-foreground" /></Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setLinks([...links, { platform: '', url: '' }])}><Plus className="h-3.5 w-3.5" />Add link</Button>
            </div>
          </Section>

          <Section title="Your relationship to this brand" hint="This decides which proof we ask for next.">
            <div className={`grid gap-3 ${err('brandType') ? 'rounded-lg ring-1 ring-[var(--destructive)] p-1' : ''}`} role="radiogroup" aria-label="Brand type">
              {TYPES.map((t) => (
                <button key={t.value} type="button" role="radio" aria-checked={form.brandType === t.value} onClick={() => set({ brandType: t.value })}
                  className={`text-left rounded-lg border p-4 transition-colors ${form.brandType === t.value ? 'border-[var(--info)] bg-[var(--info)]/5 ring-1 ring-[var(--info)]/30' : 'hover:bg-secondary/50'}`}>
                  <span className="flex items-center gap-2 font-medium text-sm">
                    <span className={`h-4 w-4 rounded-full border flex items-center justify-center ${form.brandType === t.value ? 'border-[var(--info)] bg-[var(--info)] text-white' : ''}`}>{form.brandType === t.value && <Check className="h-3 w-3" />}</span>
                    {t.title}
                  </span>
                  <span className="block text-xs text-muted-foreground mt-1 ml-6">{t.body}</span>
                </button>
              ))}
            </div>
            <FieldError message={err('brandType')} />
            {form.brandType && (
              <div className="space-y-2">
                <Label htmlFor="be-owner">{isReseller ? 'Company that owns the brand' : 'Legal name of the company that owns the brand'}<Req /></Label>
                <Input id="be-owner" value={form.legalOwnerName} onChange={(e) => set({ legalOwnerName: e.target.value })} placeholder={isReseller ? 'e.g. Big Brand Inc.' : 'e.g. Terra Loom Private Limited'} aria-invalid={!!err('legalOwnerName')} />
                <FieldError message={err('legalOwnerName')} />
              </div>
            )}
          </Section>

          {showTrademark && (
            <Section title="Trademark" hint={trademarkRequired ? 'An owned brand needs a registered trademark, or an application that has been filed.' : 'Optional for a private label. Add it if you have one.'}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Trademark status{trademarkRequired && <Req />}</Label>
                  <Select value={form.tmStatus || undefined} onValueChange={(v) => set({ tmStatus: v as TrademarkStatus })}>
                    <SelectTrigger aria-invalid={!!err('trademark.status')}><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="registered">Registered</SelectItem>
                      <SelectItem value="applied">Application filed</SelectItem>
                      {!trademarkRequired && <SelectItem value="none">No trademark</SelectItem>}
                    </SelectContent>
                  </Select>
                  <FieldError message={err('trademark.status')} />
                </div>
                {(form.tmStatus === 'registered' || form.tmStatus === 'applied') && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="be-tmnum">{form.tmStatus === 'registered' ? 'Registration number' : 'Application number'}<Req /></Label>
                      <Input id="be-tmnum" value={form.tmNumber} maxLength={40} onChange={(e) => set({ tmNumber: e.target.value })} aria-invalid={!!err('trademark.number')} />
                      <FieldError message={err('trademark.number')} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="be-tmclass">Trademark class (1 to 45)<Req /></Label>
                      <Input id="be-tmclass" type="number" min="1" max="45" value={form.tmClass} onChange={(e) => set({ tmClass: e.target.value })} aria-invalid={!!err('trademark.classNumber')} />
                      <FieldError message={err('trademark.classNumber')} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="be-tmfiled">{form.tmStatus === 'registered' ? 'Registered on' : 'Filed on'}</Label>
                      <Input id="be-tmfiled" type="date" value={form.tmFiledOn} onChange={(e) => set({ tmFiledOn: e.target.value })} />
                    </div>
                    {form.tmStatus === 'registered' && (
                      <div className="space-y-2">
                        <Label htmlFor="be-tmvalid">Valid until<Req /></Label>
                        <Input id="be-tmvalid" type="date" value={form.tmValidUntil} onChange={(e) => set({ tmValidUntil: e.target.value })} aria-invalid={!!err('trademark.validUntil')} />
                        <FieldError message={err('trademark.validUntil')} />
                      </div>
                    )}
                  </>
                )}
              </div>
              {(form.tmStatus === 'registered' || form.tmStatus === 'applied') && (
                <DocField
                  label={form.tmStatus === 'registered' ? 'Registration certificate' : 'Application acknowledgement'}
                  required accept=".pdf,image/*" url={docUrl(brand?.trademark?.certificate)} busy={busy === 'trademarkCertificate' || busy === 'rm-trademarkCertificate'}
                  onPick={uploadDoc('trademarkCertificate')} onRemove={() => removeDoc('trademarkCertificate')} error={err('trademark.certificate')}
                  hint="From the Trademark Registry (ipindia.gov.in). The number above must match this document."
                />
              )}
            </Section>
          )}

          {isReseller && (
            <Section title="Permission to sell this brand" hint="Proof that the brand owner lets you sell their products, and that you buy them from a genuine source.">
              <DocField label="Authorisation letter from the brand owner" required accept=".pdf,image/*" url={docUrl(brand?.authorisation?.letter)} busy={busy === 'authorisationLetter' || busy === 'rm-authorisationLetter'}
                onPick={uploadDoc('authorisationLetter')} onRemove={() => removeDoc('authorisationLetter')} error={err('authorisation.letter')}
                hint="On the brand owner's letterhead, naming your company, signed and dated." />
              <div className="space-y-2 max-w-xs">
                <Label htmlFor="be-authvalid">Authorisation valid until<Req /></Label>
                <Input id="be-authvalid" type="date" value={form.authValidUntil} onChange={(e) => set({ authValidUntil: e.target.value })} aria-invalid={!!err('authorisation.validUntil')} />
                <FieldError message={err('authorisation.validUntil')} />
                <p className="text-xs text-muted-foreground">When it passes, products can no longer be listed under this brand until you upload a new letter.</p>
              </div>
              <DocField label="Purchase invoice" required accept=".pdf,image/*" url={docUrl(brand?.authorisation?.purchaseInvoice)} busy={busy === 'purchaseInvoice' || busy === 'rm-purchaseInvoice'}
                onPick={uploadDoc('purchaseInvoice')} onRemove={() => removeDoc('purchaseInvoice')} error={err('authorisation.purchaseInvoice')}
                hint="A recent invoice from the brand or its distributor for the stock you sell." />
            </Section>
          )}

          <Section title="Photos of the products" hint="Show the brand name on the products or their packaging. Up to 5 photos.">
            <div className={`grid grid-cols-3 sm:grid-cols-5 gap-3 ${err('proofPhotos') ? 'rounded-lg ring-1 ring-[var(--destructive)] p-1' : ''}`}>
              {(brand?.proofPhotos || []).map((p) => (
                <div key={p.file} className="group relative aspect-square rounded-lg border overflow-hidden bg-secondary/50">
                  <a href={fileUrl(p.url)} target="_blank" rel="noreferrer"><img src={fileUrl(p.url)} alt="Product proof" className="w-full h-full object-cover" /></a>
                  <button type="button" aria-label="Remove photo" onClick={() => removeDoc('proofPhoto', p.file)} className="absolute top-1 right-1 p-1 bg-white/95 rounded-full text-[var(--destructive)] shadow-sm"><X className="h-3 w-3" /></button>
                </div>
              ))}
              {(brand?.proofPhotos?.length || 0) < 5 && (
                <>
                  <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadDoc('proofPhoto', 'photo')(f); }} />
                  <button type="button" disabled={busy === 'photo'} onClick={() => photoInput.current?.click()} className="flex flex-col items-center justify-center aspect-square rounded-lg border-2 border-dashed hover:bg-secondary/40 transition-colors">
                    {busy === 'photo' ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : <ImagePlus className="h-5 w-5 text-muted-foreground mb-1" />}
                    <span className="text-xs text-muted-foreground">Add photo</span>
                  </button>
                </>
              )}
            </div>
            <FieldError message={err('proofPhotos')} />
          </Section>

          <Section title="Brand support contact" hint="Optional. Where customers and our team can reach the brand about a product.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="be-email">Support email</Label>
                <Input id="be-email" type="email" value={form.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} placeholder="care@yourbrand.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="be-phone">Support phone</Label>
                <Input id="be-phone" value={form.contactPhone} onChange={(e) => set({ contactPhone: e.target.value })} placeholder="+91 98765 43210" />
              </div>
            </div>
          </Section>

          <Section title="Declaration">
            <label className={`flex items-start gap-3 cursor-pointer rounded-lg border p-4 ${err('declaration') ? 'border-[var(--destructive)]' : ''}`}>
              <Checkbox checked={form.declaration} onCheckedChange={(c) => set({ declaration: c === true })} className="mt-0.5" />
              <span className="text-sm">I confirm that the details and documents above are true, that I have the right to sell products under this brand, and that every product I list under it will be genuine. I understand a false declaration can lead to the brand and my account being suspended.</span>
            </label>
            <FieldError message={err('declaration')} />
          </Section>
        </div>

        <aside className="lg:sticky lg:top-20 space-y-4">
          <section className="rounded-xl border bg-card p-5 space-y-4">
            <div>
              <h2 className="font-semibold">{canSubmit ? 'Ready to submit?' : 'Save changes'}</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {!brand ? 'Save the basics first. You can then upload documents and photos.' : canSubmit ? 'An admin reviews every brand before products can go live under it.' : 'Your edits are saved to this brand.'}
              </p>
            </div>
            {canSubmit && (
              <ul className="space-y-2 text-sm">
                {!brand && <li className="text-muted-foreground">Save a draft to see what is still needed.</li>}
                {brand && checklist.length === 0 && <li className="flex items-center gap-2.5"><span className="h-4 w-4 rounded-full bg-[var(--success)] text-white flex items-center justify-center shrink-0"><Check className="h-2.5 w-2.5" /></span>Everything is in. Ready to submit.</li>}
                {checklist.map((m) => (
                  <li key={m.field} className="flex items-start gap-2.5 text-muted-foreground"><Circle className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" /><span>{m.message}</span></li>
                ))}
              </ul>
            )}
            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur p-3 flex gap-2 lg:static lg:border-0 lg:bg-transparent lg:backdrop-blur-none lg:p-0 lg:flex-col">
              <Button type="button" variant={canSubmit ? 'outline' : 'default'} className="flex-1 lg:w-full h-11" disabled={saving || !!busy} onClick={() => save()}>{saving ? 'Saving…' : canSubmit ? 'Save draft' : 'Save changes'}</Button>
              {canSubmit && <Button type="button" className="flex-1 lg:w-full h-11" disabled={saving || !!busy} onClick={submit}>{status === 'rejected' ? 'Submit again' : 'Submit for review'}</Button>}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
