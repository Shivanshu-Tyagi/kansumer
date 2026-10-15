import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Link } from 'react-router';
import { AlertTriangle, Award, CheckCircle2, Clock, FileText, Loader2, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { deleteBrand, fetchMyBrands } from '../store/slices/brandSlice';
import { getImageUrl } from '../utils/imageHelper';
import type { Brand } from '../types/brand';
import { Button } from './ui/button';
import { Modal } from './Modal';

const MAX_BRANDS = 10;

const STATUS: Record<string, { label: string; dot: string; note: string; icon: React.ReactNode }> = {
  draft: { label: 'Draft', dot: 'bg-muted-foreground/50', note: 'Not sent yet. Finish the details and submit it for admin review.', icon: <FileText className="h-4 w-4" /> },
  pending: { label: 'Waiting for admin review', dot: 'bg-[var(--warning)]', note: "You'll be notified once an admin verifies it. You can keep editing until then.", icon: <Clock className="h-4 w-4" /> },
  under_review: { label: 'Back in review', dot: 'bg-[var(--info)]', note: 'A change reopened verification. Products already listed are unaffected, but new listings wait for the re-review.', icon: <Clock className="h-4 w-4" /> },
  verified: { label: 'Verified', dot: 'bg-[var(--success)]', note: 'Live. Editing its details sends it back for re-review.', icon: <CheckCircle2 className="h-4 w-4" /> },
  rejected: { label: 'Rejected', dot: 'bg-[var(--destructive)]', note: 'Update the details and save to resubmit for review.', icon: <AlertTriangle className="h-4 w-4" /> },
};

/** The seller's brands: a card each with its own verification state, plus add / edit / remove. Used by the Brands page and the onboarding step. */
export function BrandsManager({ from }: { from?: 'onboarding' }) {
  const dispatch = useDispatch<AppDispatch>();
  const { brands, loading, loaded } = useSelector((s: RootState) => s.sellerBrand);
  const [toDelete, setToDelete] = React.useState<Brand | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => { dispatch(fetchMyBrands()); }, [dispatch]);

  const suffix = from ? `?from=${from}` : '';
  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await dispatch(deleteBrand(toDelete._id)).unwrap();
      toast.success(`${toDelete.name} removed`);
      setToDelete(null);
    } catch (error: any) {
      toast.error(error?.message || 'Could not remove the brand');
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !loaded) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-[var(--info)]" /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {brands.length === 0 ? 'No brands yet.' : `${brands.length} of ${MAX_BRANDS} brands.`} Each one is verified by admin separately.
        </p>
        <Button asChild disabled={brands.length >= MAX_BRANDS} className="gap-1.5 shrink-0"><Link to={`/brand/new${suffix}`}><Plus className="h-4 w-4" />Add a brand</Link></Button>
      </div>

      {brands.length === 0 ? (
        <div className="flex flex-col items-center text-center rounded-xl border bg-card py-14 px-4">
          <Award className="h-9 w-9 text-muted-foreground/50 mb-3" />
          <p className="font-medium">Create your first brand</p>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">Customers shop by brand, and products can only go live under a verified one. Your company can run as many as you need.</p>
          <Button asChild className="mt-4"><Link to={`/brand/new${suffix}`}>Add a brand</Link></Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {brands.map((b) => {
            const st = STATUS[b.verificationStatus] || STATUS.pending;
            return (
              <div key={b._id} className="rounded-xl border bg-card p-5 flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  {b.logo ? (
                    <img src={getImageUrl(b.logo)} alt="" className="h-12 w-12 rounded-lg object-cover border shrink-0" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
                  ) : (
                    <div className="h-12 w-12 rounded-lg bg-secondary border flex items-center justify-center text-muted-foreground shrink-0"><Award className="h-5 w-5" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{b.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{b.category || b.description || 'No category'}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
                    <span className={`h-2 w-2 rounded-full ${st.dot}`} aria-hidden />
                    {b.verificationStatus === 'verified' && !b.isActive ? 'Suspended' : st.label}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">{st.icon}<span>{st.note}</span></p>
                {['draft', 'rejected'].includes(b.verificationStatus) && (b.missing?.length ?? 0) > 0 && (
                  <p className="text-xs text-muted-foreground">{b.missing!.length} thing{b.missing!.length === 1 ? '' : 's'} still needed, starting with: {b.missing![0].message}</p>
                )}
                {b.blockReason && b.verificationStatus === 'verified' && <p className="text-sm font-medium text-[var(--destructive)]">{b.blockReason}.</p>}
                {b.verificationStatus === 'rejected' && b.rejectionReason && <p className="text-sm font-medium text-[var(--destructive)]">Reason: {b.rejectionReason}</p>}
                <div className="flex items-center justify-between pt-1 border-t">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Package className="h-3.5 w-3.5" />{b.productCount ?? 0} product{b.productCount === 1 ? '' : 's'}</span>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" className="gap-1.5" asChild><Link to={`/brand/${b._id}${suffix}`}><Pencil className="h-3.5 w-3.5" />{b.verificationStatus === 'draft' ? 'Continue' : b.verificationStatus === 'rejected' ? 'Fix and resubmit' : 'Open'}</Link></Button>
                    <Button size="sm" variant="ghost" disabled={(b.productCount ?? 0) > 0} title={(b.productCount ?? 0) > 0 ? 'Move or delete its products first' : 'Remove brand'} onClick={() => setToDelete(b)} aria-label={`Remove ${b.name}`}>
                      <Trash2 className="h-4 w-4 text-[var(--destructive)]" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Remove this brand?"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="destructive" disabled={deleting} onClick={confirmDelete}>{deleting ? 'Removing…' : 'Remove brand'}</Button>
          </div>
        }
      >
        <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{toDelete?.name}</span> has no products, so it can be removed. This can’t be undone.</p>
      </Modal>
    </div>
  );
}
