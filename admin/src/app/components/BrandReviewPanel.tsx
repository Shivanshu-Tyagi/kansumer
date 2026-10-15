import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Loader2, XCircle } from 'lucide-react';
import { AppDispatch } from '../store';
import { reviewBrand } from '../store/slices/brandSlice';
import { brandAPI } from '../services/api';
import { apiFileUrl, getImageUrl } from '../utils/imageHelper';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';

const TYPE_LABEL: Record<string, string> = { owner: 'Owns the brand', private_label: 'Private label', authorised_reseller: 'Authorised seller' };
const TM_LABEL: Record<string, string> = { registered: 'Registered', applied: 'Application filed', none: 'No trademark' };
const STATUS_LABEL: Record<string, string> = { draft: 'Draft', pending: 'Waiting for review', under_review: 'Back in review', verified: 'Verified', rejected: 'Rejected' };
const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const expired = (iso?: string) => !!iso && new Date(iso) < new Date();

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) =>
  children ? (
    <div className="grid grid-cols-[130px_1fr] gap-3 text-sm py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  ) : null;

const Doc = ({ label, url }: { label: string; url?: string }) => (
  <div className="flex items-center gap-2.5 rounded-lg border p-3 text-sm">
    <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
    <span className="flex-1">{label}</span>
    {url ? <a href={apiFileUrl(url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">Open <ExternalLink className="h-3 w-3" /></a> : <span className="text-xs text-rose-600">Missing</span>}
  </div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
    {children}
  </section>
);

/** Everything a reviewer needs to decide on one brand, with the decision at the bottom. */
export function BrandReviewPanel({ brandId, onClose }: { brandId: string | null; onClose: () => void }) {
  const dispatch = useDispatch<AppDispatch>();
  const [brand, setBrand] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (id: string) => {
    setLoading(true);
    try {
      setBrand((await brandAPI.getOne(id)).data.data);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Couldn't load the brand");
      onClose();
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    setBrand(null);
    setRejecting(false);
    setReason('');
    if (brandId) load(brandId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId]);

  const decide = async (status: 'verified' | 'rejected') => {
    setBusy(true);
    try {
      await dispatch(reviewBrand({ id: brand._id, status, reason: reason.trim() })).unwrap();
      toast.success(status === 'verified' ? `${brand.name} verified. Products can now go live under it.` : `${brand.name} rejected. The seller can fix it and send it again.`);
      onClose();
    } catch (e: any) {
      toast.error(typeof e === 'string' ? e : 'Could not save the decision');
    } finally {
      setBusy(false);
    }
  };

  const b = brand;
  const tm = b?.trademark || {};
  const auth = b?.authorisation || {};
  const legacy = b && !b.brandType;
  const decidable = b && ['pending', 'under_review', 'rejected', 'verified'].includes(b.verificationStatus);
  const canApprove = b && ['pending', 'under_review', 'rejected'].includes(b.verificationStatus);

  return (
    <Sheet open={!!brandId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-xl p-0 gap-0 flex flex-col">
        <SheetHeader className="border-b p-5 pr-12 space-y-1">
          <SheetTitle className="flex items-center gap-3 text-base">
            {b?.logo && <img src={getImageUrl(b.logo)} alt="" className="h-9 w-9 rounded-md object-cover border" />}
            {b?.name || 'Brand'}
          </SheetTitle>
          <SheetDescription asChild>
            <p className="text-xs text-muted-foreground">
              {b ? <>{STATUS_LABEL[b.verificationStatus]}{b.owner?.businessName || b.owner?.name ? ` · by ${b.owner.businessName || b.owner.name}` : ''}{b.submittedAt ? ` · submitted ${date(b.submittedAt)}` : ''}</> : 'Loading…'}
            </p>
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading && <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}
          {b && (
            <>
              {b.conflicts?.length > 0 && (
                <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">Another seller has the same brand name or trademark number</p>
                    <ul className="mt-1 space-y-0.5">
                      {b.conflicts.map((c: any) => (
                        <li key={c.brandId}>{c.seller}: “{c.name}”, {STATUS_LABEL[c.verificationStatus]?.toLowerCase()}{c.brandType ? `, ${TYPE_LABEL[c.brandType]?.toLowerCase()}` : ''}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              {legacy && (
                <div className="rounded-lg border bg-muted/40 p-3.5 text-sm text-muted-foreground">
                  This brand was created before brands had to give ownership details and proof, so there is nothing more to check.
                </div>
              )}
              {b.verificationStatus === 'rejected' && b.rejectionReason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900"><span className="font-medium">Rejected:</span> {b.rejectionReason}</div>
              )}

              <Section title="Brand">
                <dl>
                  <Row label="Category">{b.category}</Row>
                  <Row label="Description">{b.description}</Row>
                  <Row label="Story"><span className="whitespace-pre-line">{b.story}</span></Row>
                  <Row label="Website">{b.website && <a href={b.website} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">{b.website}</a>}</Row>
                  <Row label="Country">{b.country}</Row>
                  <Row label="Social">{b.socialLinks?.length > 0 && b.socialLinks.map((l: any) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="block text-blue-600 hover:underline">{l.platform}: {l.url}</a>)}</Row>
                </dl>
              </Section>

              {!legacy && (
                <>
                  <Section title="Ownership">
                    <dl>
                      <Row label="Seller says">{TYPE_LABEL[b.brandType]}</Row>
                      <Row label="Brand owner">{b.legalOwnerName}</Row>
                    </dl>
                  </Section>

                  {(tm.status || tm.certificate) && (
                    <Section title="Trademark">
                      <dl>
                        <Row label="Status">{TM_LABEL[tm.status]}</Row>
                        <Row label="Number">{tm.number}</Row>
                        <Row label="Class">{tm.classNumber}</Row>
                        <Row label="Filed on">{date(tm.filedOn)}</Row>
                        <Row label="Valid until">{tm.validUntil && <span className={expired(tm.validUntil) ? 'text-rose-600 font-medium' : ''}>{date(tm.validUntil)}{expired(tm.validUntil) ? ' (expired)' : ''}</span>}</Row>
                      </dl>
                      {tm.status !== 'none' && <Doc label={tm.status === 'registered' ? 'Registration certificate' : 'Application acknowledgement'} url={tm.certificate} />}
                      <p className="text-xs text-muted-foreground">Check the number and class against the Trademark Registry (ipindia.gov.in) and the owner name on the certificate.</p>
                    </Section>
                  )}

                  {b.brandType === 'authorised_reseller' && (
                    <Section title="Permission to sell">
                      <dl>
                        <Row label="Valid until">{auth.validUntil && <span className={expired(auth.validUntil) ? 'text-rose-600 font-medium' : ''}>{date(auth.validUntil)}{expired(auth.validUntil) ? ' (expired)' : ''}</span>}</Row>
                      </dl>
                      <Doc label="Authorisation letter" url={auth.letter} />
                      <Doc label="Purchase invoice" url={auth.purchaseInvoice} />
                    </Section>
                  )}

                  <Section title={`Product photos (${b.proofPhotos?.length || 0})`}>
                    {b.proofPhotos?.length ? (
                      <div className="grid grid-cols-3 gap-2">
                        {b.proofPhotos.map((p: any) => (
                          <a key={p.file} href={apiFileUrl(p.url)} target="_blank" rel="noreferrer" className="aspect-square rounded-lg border overflow-hidden bg-muted"><img src={apiFileUrl(p.url)} alt="Product proof" className="h-full w-full object-cover" /></a>
                        ))}
                      </div>
                    ) : <p className="text-sm text-rose-600">No photos.</p>}
                  </Section>

                  <Section title="Contact and declaration">
                    <dl>
                      <Row label="Support email">{b.contact?.email}</Row>
                      <Row label="Support phone">{b.contact?.phone}</Row>
                      <Row label="Declaration">{b.declaration?.acceptedAt ? `Accepted ${date(b.declaration.acceptedAt)}` : <span className="text-rose-600">Not accepted</span>}</Row>
                    </dl>
                  </Section>
                </>
              )}
            </>
          )}
        </div>

        {b && decidable && (
          <div className="border-t p-4 space-y-3 bg-card">
            {rejecting ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">Why is it being rejected? <span className="font-normal text-muted-foreground">The seller sees this.</span></p>
                <Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The trademark number does not match the certificate." className="min-h-[70px]" />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setRejecting(false)}>Back</Button>
                  <Button size="sm" variant="destructive" disabled={busy || reason.trim().length < 3} onClick={() => decide('rejected')} className="gap-1.5"><XCircle className="h-4 w-4" />Reject brand</Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50" disabled={busy} onClick={() => setRejecting(true)}>{b.verificationStatus === 'verified' ? 'Reject (take down)' : 'Reject'}</Button>
                {canApprove && <Button size="sm" disabled={busy} onClick={() => decide('verified')} className="gap-1.5">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Verify brand</Button>}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
