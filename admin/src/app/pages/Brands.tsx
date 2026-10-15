import { getImageUrl } from '../utils/imageHelper';
import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchBrands, reviewBrand, updateBrandThunk, setCurationThunk, setSpotlightThunk, Brand, BrandVerificationStatus } from '../store/slices/brandSlice';
import { brandAPI } from '../services/api';
import { Search, X, MoreVertical, XCircle, Award, Image as ImageIcon, Ban, RotateCcw, Sparkles, Star } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { toast } from 'sonner';
import { StatTiles } from '../components/StatTiles';
import { BrandReviewPanel } from '../components/BrandReviewPanel';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { useScreenStats } from '../hooks/useScreenStats';
import { Building2 as StatBuilding2, Hourglass as StatHourglass, BadgeCheck as StatBadgeCheck, Sparkles as StatSparkles } from 'lucide-react';

const STATUS_TABS: { value: BrandVerificationStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Drafts' },
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under review' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
];

const STATUS_BADGE: Record<BrandVerificationStatus, { variant: any; label: string }> = {
  draft: { variant: 'outline', label: 'Draft' },
  pending: { variant: 'secondary', label: 'Pending' },
  under_review: { variant: 'outline', label: 'Under review' },
  verified: { variant: 'default', label: 'Verified' },
  rejected: { variant: 'destructive', label: 'Rejected' },
};

export function Brands() {
  const dispatch = useDispatch<AppDispatch>();
  const { brands, loading } = useSelector((state: RootState) => state.brand);
  const stats = useScreenStats<{ total: number; awaitingReview: number; verified: number; rejected: number; curated: number }>('admin', 'brands', brands);
  const [tab, setTab] = useState<BrandVerificationStatus | 'all'>('all');
  const [rejectTarget, setRejectTarget] = useState<Brand | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [curateTarget, setCurateTarget] = useState<Brand | null>(null);
  const [curationNote, setCurationNote] = useState('');
  const [spotlightTarget, setSpotlightTarget] = useState<Brand | null>(null);
  const [spotlightHeadline, setSpotlightHeadline] = useState('');
  const [spotlightNote, setSpotlightNote] = useState('');
  // Fetched independently of the tab-filtered `brands` list below (which
  // only ever holds one status at a time) so the "currently spotlighted"
  // indicator stays accurate no matter which tab is active.
  const [currentlySpotlighted, setCurrentlySpotlighted] = useState<Brand | null>(null);

  const refreshSpotlight = () => {
    brandAPI.getSpotlight().then((res: any) => setCurrentlySpotlighted(res.data.data)).catch(() => {});
  };

  useEffect(() => {
    refreshSpotlight();
  }, []);

  const load = (status: BrandVerificationStatus | 'all') => {
    dispatch(fetchBrands(status === 'all' ? undefined : status));
  };

  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const handleVerify = async (brand: Brand) => {
    try {
      await dispatch(reviewBrand({ id: brand._id, status: 'verified' })).unwrap();
      toast.success(`${brand.name} verified — their products can now go live`);
    } catch (error: any) {
      toast.error(error || 'Failed to verify brand');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    try {
      await dispatch(reviewBrand({ id: rejectTarget._id, status: 'rejected', reason: rejectReason })).unwrap();
      toast.success(`${rejectTarget.name} rejected`);
      setRejectTarget(null);
      setRejectReason('');
    } catch (error: any) {
      toast.error(error || 'Failed to reject brand');
    }
  };

  const handleToggleActive = async (brand: Brand) => {
    try {
      await dispatch(updateBrandThunk({ id: brand._id, data: { isActive: !brand.isActive } })).unwrap();
      toast.success(brand.isActive ? `${brand.name} suspended` : `${brand.name} reinstated`);
    } catch (error: any) {
      toast.error(error || 'Failed to update brand');
    }
  };

  const handleUncurate = async (brand: Brand) => {
    try {
      await dispatch(setCurationThunk({ id: brand._id, isCurated: false })).unwrap();
      toast.success(`${brand.name} removed from curation`);
    } catch (error: any) {
      toast.error(error || 'Failed to update curation status');
    }
  };

  const handleCurate = async () => {
    if (!curateTarget) return;
    try {
      await dispatch(setCurationThunk({ id: curateTarget._id, isCurated: true, curationNote })).unwrap();
      toast.success(`${curateTarget.name} marked as curated`);
      setCurateTarget(null);
      setCurationNote('');
    } catch (error: any) {
      toast.error(error || 'Failed to update curation status');
    }
  };

  const handleUnspotlight = async (brand: Brand) => {
    try {
      await dispatch(setSpotlightThunk({ id: brand._id, isSpotlighted: false })).unwrap();
      toast.success(`${brand.name} removed from the homepage spotlight`);
      refreshSpotlight();
    } catch (error: any) {
      toast.error(error || 'Failed to update spotlight status');
    }
  };

  const handleSpotlight = async () => {
    if (!spotlightTarget) return;
    try {
      await dispatch(setSpotlightThunk({
        id: spotlightTarget._id, isSpotlighted: true, spotlightHeadline, spotlightNote,
      })).unwrap();
      toast.success(`${spotlightTarget.name} is now the homepage spotlight`);
      setSpotlightTarget(null);
      setSpotlightHeadline('');
      setSpotlightNote('');
      refreshSpotlight();
    } catch (error: any) {
      toast.error(error || 'Failed to update spotlight status');
    }
  };

  const [search, setSearch] = useState('');
  const [reviewId, setReviewId] = useState<string | null>(null);
  const term = search.trim().toLowerCase();
  const rows = brands.filter((b: Brand) => !term || [b.name, b.category, b.website, b.owner?.businessName, b.owner?.name, b.owner?.email].some((v) => String(v || '').toLowerCase().includes(term)));
  const tabTile = (key: BrandVerificationStatus | 'all') => ({ onClick: () => setTab(tab === key ? 'all' : key), active: tab === key });

  const verdict = (b: Brand) => {
    if (b.verificationStatus === 'verified' && !b.isActive) return { label: 'Suspended', dot: 'bg-slate-400', text: 'text-muted-foreground' };
    return {
      draft: { label: 'Draft', dot: 'bg-slate-400', text: 'text-muted-foreground' },
      pending: { label: 'Pending', dot: 'bg-amber-500', text: 'text-amber-700' },
      under_review: { label: 'Under review', dot: 'bg-amber-500', text: 'text-amber-700' },
      verified: { label: 'Verified', dot: 'bg-emerald-500' },
      rejected: { label: 'Rejected', dot: 'bg-rose-500', text: 'text-rose-700' },
    }[b.verificationStatus];
  };

  const Actions = ({ b }: { b: Brand }) => {
    const awaiting = b.verificationStatus === 'pending' || b.verificationStatus === 'under_review';
    return (
      <div className="flex items-center justify-end gap-1">
        {/* Decisions are made in the review panel, where the proof is, never blind from the list */}
        <Button size="sm" variant={awaiting ? 'default' : 'outline'} onClick={(e) => { e.stopPropagation(); setReviewId(b._id); }}>{awaiting ? 'Review' : 'Details'}</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full" aria-label={`More actions for ${b.name}`} onClick={(e) => e.stopPropagation()}><MoreVertical className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
            {b.verificationStatus === 'verified' && (
              b.isCurated
                ? <DropdownMenuItem onClick={() => handleUncurate(b)}><Sparkles className="mr-2 h-4 w-4" />Remove from curation</DropdownMenuItem>
                : <DropdownMenuItem onClick={() => { setCurateTarget(b); setCurationNote(''); }}><Sparkles className="mr-2 h-4 w-4" />Mark as curated</DropdownMenuItem>
            )}
            {b.verificationStatus === 'verified' && b.isCurated && (
              b.isSpotlighted
                ? <DropdownMenuItem onClick={() => handleUnspotlight(b)}><Star className="mr-2 h-4 w-4" />Remove from spotlight</DropdownMenuItem>
                : <DropdownMenuItem onClick={() => { setSpotlightTarget(b); setSpotlightHeadline(`Meet ${b.name}`); setSpotlightNote(''); }}><Star className="mr-2 h-4 w-4" />Feature on homepage</DropdownMenuItem>
            )}
            {b.verificationStatus === 'verified' && <DropdownMenuItem onClick={() => setRejectTarget(b)}><XCircle className="mr-2 h-4 w-4" />Reject</DropdownMenuItem>}
            <DropdownMenuItem onClick={() => handleToggleActive(b)}>
              {b.isActive ? <Ban className="mr-2 h-4 w-4" /> : <RotateCcw className="mr-2 h-4 w-4" />}
              {b.isActive ? 'Suspend brand' : 'Reinstate brand'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  const columns: ListColumn<Brand>[] = [
    {
      key: 'brand',
      label: 'Brand',
      sortValue: (b) => b.name.toLowerCase(),
      render: (b) => (
        <div className="flex items-center gap-3 min-w-0">
          {b.logo ? (
            <img src={getImageUrl(b.logo)} alt="" className="h-10 w-10 rounded-md object-cover border" />
          ) : (
            <div className="h-10 w-10 rounded-md bg-secondary border flex items-center justify-center text-muted-foreground"><ImageIcon className="h-4 w-4" /></div>
          )}
          <div className="min-w-0">
            <p className="font-medium truncate max-w-[260px] flex items-center gap-1.5">
              {b.name}
              {b.isCurated && <span title={b.curationNote || 'Curated'}><Sparkles className="h-3.5 w-3.5 text-amber-500" /></span>}
              {b.isSpotlighted && <span title="Homepage spotlight"><Star className="h-3.5 w-3.5 text-violet-500" /></span>}
            </p>
            <p className="text-xs text-muted-foreground truncate max-w-[260px]">
              {b.owner && (b.owner.businessName || b.owner.name) ? <>by {b.owner.businessName || b.owner.name}{b.owner.brandCount > 1 && <span> · {b.owner.brandCount} brands</span>}</> : b.category || b.description || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      className: 'w-56',
      sortValue: (b) => ['pending', 'under_review', 'verified', 'rejected'].indexOf(b.verificationStatus),
      render: (b) => (
        <div>
          <DotLabel {...verdict(b)} />
          {b.verificationStatus === 'rejected' && b.rejectionReason && <p className="text-xs text-muted-foreground mt-0.5 ml-4 truncate max-w-[200px]" title={b.rejectionReason}>{b.rejectionReason}</p>}
        </div>
      ),
    },
    { key: 'actions', label: '', className: 'w-56', render: (b) => <Actions b={b} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
        <p className="text-sm text-muted-foreground mt-1">
          A seller can run several brands, and each one is reviewed here on its own. Products can only go live under a verified brand.
          {currentlySpotlighted ? <> Homepage spotlight: <span className="font-medium text-foreground">{currentlySpotlighted.name}</span>.</> : null}
        </p>
      </div>

      <StatTiles
        tiles={[
          { label: 'All brands', value: stats?.total, hint: stats ? `${stats.rejected} rejected` : undefined, icon: StatBuilding2, tone: 'neutral', onClick: () => setTab('all'), active: tab === 'all' },
          { label: 'Awaiting review', value: stats?.awaitingReview, hint: 'Pending or under review', icon: StatHourglass, tone: (stats?.awaitingReview ?? 0) > 0 ? 'warning' : 'neutral', ...tabTile('pending') },
          { label: 'Verified', value: stats?.verified, hint: 'Can list products', icon: StatBadgeCheck, tone: 'success', ...tabTile('verified') },
          { label: 'Curated', value: stats?.curated, hint: 'Hand-picked by the team', icon: StatSparkles, tone: 'info' },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by brand or category…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={tab} onValueChange={(v) => setTab(v as BrandVerificationStatus | 'all')}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_TABS.map((t) => <SelectItem key={t.value} value={t.value}>{t.value === 'all' ? 'All brands' : t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(b) => b._id}
          onRowClick={(b) => setReviewId(b._id)}
          loading={loading}
          mobileCard={(b) => (
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium truncate">{b.name}</p>
                <DotLabel {...verdict(b)} className="text-xs" />
              </div>
              <p className="text-xs text-muted-foreground truncate">{b.category || b.description || '—'}</p>
              <Actions b={b} />
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <Award className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No brands match your search' : 'No brands in this view'}</p>
              {(term || tab !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setTab('all'); }}>Show all brands</Button>}
            </div>
          }
        />
      </div>

      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Reject {rejectTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <Label htmlFor="reason">Reason (shown to the seller)</Label>
            <Textarea
              id="reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Website doesn't match the claimed brand name — please provide proof of ownership."
              className="min-h-[100px]"
            />
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleReject}>
              Reject Brand
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!curateTarget} onOpenChange={(open) => !open && setCurateTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Curate {curateTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <Label htmlFor="curation-note">Why this brand? (shown to customers, optional)</Label>
            <Textarea
              id="curation-note"
              value={curationNote}
              onChange={(e) => setCurationNote(e.target.value)}
              placeholder="e.g. Selected because it combines simple design with locally produced materials."
              className="min-h-[100px]"
              maxLength={280}
            />
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setCurateTarget(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCurate} className="bg-amber-600 hover:bg-amber-700">
              Mark as Curated
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!spotlightTarget} onOpenChange={(open) => !open && setSpotlightTarget(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Spotlight {spotlightTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-xs text-gray-500">
              Only one brand can be spotlighted at a time — this replaces {currentlySpotlighted ? currentlySpotlighted.name : 'any current spotlight'} on the homepage.
            </p>
            <div className="space-y-2">
              <Label htmlFor="spotlight-headline">Headline</Label>
              <Input
                id="spotlight-headline"
                value={spotlightHeadline}
                onChange={(e) => setSpotlightHeadline(e.target.value)}
                placeholder="Meet Brand Name"
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="spotlight-note">Why it's interesting (shown to customers)</Label>
              <Textarea
                id="spotlight-note"
                value={spotlightNote}
                onChange={(e) => setSpotlightNote(e.target.value)}
                placeholder="What makes this brand worth featuring right now?"
                className="min-h-[100px]"
                maxLength={600}
              />
            </div>
          </div>
          <DialogFooter className="pt-4 gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setSpotlightTarget(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSpotlight} className="bg-purple-600 hover:bg-purple-700">
              Set as Spotlight
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BrandReviewPanel brandId={reviewId} onClose={() => setReviewId(null)} />
    </div>
  );
}
