import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchBrands, reviewBrand, updateBrandThunk, setCurationThunk, setSpotlightThunk, Brand, BrandVerificationStatus } from '../store/slices/brandSlice';
import { brandAPI } from '../services/api';
import { CheckCircle2, XCircle, Award, Loader2, Image as ImageIcon, Ban, RotateCcw, Globe, Sparkles, Star } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { toast } from 'sonner';

const STATUS_TABS: { value: BrandVerificationStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under review' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
];

const STATUS_BADGE: Record<BrandVerificationStatus, { variant: any; label: string }> = {
  pending: { variant: 'secondary', label: 'Pending' },
  under_review: { variant: 'outline', label: 'Under review' },
  verified: { variant: 'default', label: 'Verified' },
  rejected: { variant: 'destructive', label: 'Rejected' },
};

export function Brands() {
  const dispatch = useDispatch<AppDispatch>();
  const { brands, loading } = useSelector((state: RootState) => state.brand);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Brand Verification</h1>
        <p className="text-sm text-gray-500 mt-1">
          Sellers submit one brand each from their own portal. Verify it here before their products can go live.
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/50 px-4 py-3">
        <Star className="h-4 w-4 text-amber-600 shrink-0" />
        {currentlySpotlighted ? (
          <p className="text-sm text-gray-700">
            Currently spotlighted: <span className="font-semibold text-gray-900">{currentlySpotlighted.name}</span>
          </p>
        ) : (
          <p className="text-sm text-gray-500">No brand is currently spotlighted on the homepage.</p>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as BrandVerificationStatus | 'all')}>
        <TabsList>
          {STATUS_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-600" />
              Brands
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                <TableHead className="font-semibold py-4">Brand</TableHead>
                <TableHead className="font-semibold">Category</TableHead>
                <TableHead className="font-semibold">Status</TableHead>
                <TableHead className="font-semibold">Active</TableHead>
                <TableHead className="font-semibold">Curated</TableHead>
                <TableHead className="font-semibold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {brands.map((brand) => (
                <TableRow key={brand._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                  <TableCell className="py-4">
                    <div className="flex items-center gap-3">
                      {brand.logo ? (
                        <img
                          src={brand.logo}
                          alt={brand.name}
                          className="w-10 h-10 rounded-lg object-cover border border-gray-200 shadow-sm"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 border border-gray-200">
                          <ImageIcon className="h-5 w-5" />
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-gray-900">{brand.name}</p>
                        <p className="text-xs text-gray-500 max-w-xs truncate">{brand.description}</p>
                        {brand.website && (
                          <a
                            href={brand.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <Globe className="h-3 w-3" /> {brand.website.replace(/^https?:\/\//, '')}
                          </a>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">{brand.category || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE[brand.verificationStatus].variant} className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {STATUS_BADGE[brand.verificationStatus].label}
                    </Badge>
                    {brand.verificationStatus === 'rejected' && brand.rejectionReason && (
                      <p className="text-xs text-red-500 mt-1 max-w-[180px]">{brand.rejectionReason}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={brand.isActive ? 'default' : 'secondary'} className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {brand.isActive ? 'Active' : 'Suspended'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {brand.isCurated ? (
                      <Badge className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 hover:bg-amber-100">
                        <Sparkles className="h-3 w-3 mr-1" /> Curated
                      </Badge>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-2 justify-end">
                      {brand.verificationStatus === 'verified' && (
                        brand.isCurated ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleUncurate(brand)}
                            className="h-8 gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50"
                            title="Remove from curation"
                          >
                            <Sparkles className="h-3.5 w-3.5" /> Uncurate
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => { setCurateTarget(brand); setCurationNote(''); }}
                            className="h-8 gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50"
                            title="Mark as curated"
                          >
                            <Sparkles className="h-3.5 w-3.5" /> Curate
                          </Button>
                        )
                      )}
                      {brand.verificationStatus === 'verified' && brand.isCurated && (
                        brand.isSpotlighted ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleUnspotlight(brand)}
                            className="h-8 gap-1.5 text-purple-700 border-purple-200 hover:bg-purple-50"
                            title="Remove from homepage spotlight"
                          >
                            <Star className="h-3.5 w-3.5" /> Unspotlight
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSpotlightTarget(brand);
                              setSpotlightHeadline(`Meet ${brand.name}`);
                              setSpotlightNote('');
                            }}
                            className="h-8 gap-1.5 text-purple-700 border-purple-200 hover:bg-purple-50"
                            title="Feature on the homepage"
                          >
                            <Star className="h-3.5 w-3.5" /> Spotlight
                          </Button>
                        )
                      )}
                      {brand.verificationStatus !== 'verified' && (
                        <Button
                          size="sm"
                          onClick={() => handleVerify(brand)}
                          className="h-8 gap-1.5 bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                        </Button>
                      )}
                      {brand.verificationStatus !== 'rejected' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRejectTarget(brand)}
                          className="h-8 gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(brand)}
                        className="h-8 gap-1.5 text-gray-600 border-gray-200"
                        title={brand.isActive ? 'Suspend' : 'Reinstate'}
                      >
                        {brand.isActive ? <Ban className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {brands.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center">
                    <Award className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 font-medium">No brands in this view</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
    </div>
  );
}
