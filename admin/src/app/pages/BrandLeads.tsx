import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { RootState, AppDispatch } from '../store';
import { fetchBrandLeads, createBrandLeadThunk, BrandLead, BrandLeadStatus, PIPELINE_STATUSES } from '../store/slices/brandLeadSlice';
import { Plus, Target, Search, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { StatTiles } from '../components/StatTiles';
import { DotLabel } from '../components/DotLabel';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';
import { Target as StatTarget, Activity as StatActivity, Flame as StatFlame, BadgeCheck as StatBadgeCheck } from 'lucide-react';

const STATUS_LABELS: Record<BrandLeadStatus, string> = {
  lead: 'Lead',
  contacted: 'Contacted',
  interested: 'Interested',
  negotiation: 'Negotiation',
  agreement: 'Agreement',
  documents_pending: 'Documents Pending',
  verification: 'Verification',
  approved: 'Approved',
  rejected: 'Rejected',
  live: 'Live',
};

const emptyForm = { brandName: '', category: '', contactName: '', contactEmail: '', contactPhone: '', potential: 'medium' as const };

export function BrandLeads() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { leads, loading } = useSelector((state: RootState) => state.brandLead);
  const stats = useScreenStats<{ total: number; inPipeline: number; live: number; highPotential: number }>('admin', 'brand-leads', leads);
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  // All leads once; the stage filter is applied here so the tiles and dropdown can share it
  useEffect(() => {
    dispatch(fetchBrandLeads(undefined));
  }, [dispatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const lead = await dispatch(createBrandLeadThunk(formData)).unwrap();
      toast.success(`${lead.brandName} added to the pipeline`);
      setIsDialogOpen(false);
      setFormData(emptyForm);
    } catch (error: any) {
      toast.error(error || 'Failed to add brand lead');
    }
  };

  const OPEN = (l: BrandLead) => l.status !== 'rejected' && l.status !== 'live';
  const matches = (l: BrandLead) =>
    filter === 'all' ? true : filter === 'pipeline' ? OPEN(l) : filter === 'high' ? l.potential === 'high' && OPEN(l) : l.status === filter;
  const term = search.trim().toLowerCase();
  const rows = leads.filter((l: BrandLead) => matches(l) && (!term || [l.brandName, l.category, l.contactName, l.contactEmail].some((v) => String(v || '').toLowerCase().includes(term))));
  const tile = (key: string) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });
  const DOT: Record<string, string> = { live: 'bg-emerald-500', approved: 'bg-emerald-500', rejected: 'bg-slate-400' };
  const stageOrder = PIPELINE_STATUSES as readonly string[];

  const columns: ListColumn<BrandLead>[] = [
    {
      key: 'brand',
      label: 'Brand',
      sortValue: (l) => l.brandName.toLowerCase(),
      render: (l) => (
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[260px]">{l.brandName}</p>
          <p className="text-xs text-muted-foreground truncate max-w-[260px]">
            {l.category || '—'}
            {l.linkedBrand && <span className="text-emerald-600 font-medium"> · linked to a live brand</span>}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      sortValue: (l) => String(l.contactName || l.contactEmail || l.contactPhone || '').toLowerCase(),
      render: (l) =>
        l.contactName || l.contactEmail || l.contactPhone ? (
          <div className="min-w-0">
            <p className="truncate max-w-[220px]">{l.contactName || l.contactEmail}</p>
            {l.contactName && (l.contactEmail || l.contactPhone) && <p className="text-xs text-muted-foreground truncate max-w-[220px]">{l.contactEmail || l.contactPhone}</p>}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: 'status',
      label: 'Stage',
      className: 'w-44',
      sortValue: (l) => stageOrder.indexOf(l.status),
      render: (l) => <DotLabel label={STATUS_LABELS[l.status]} dot={DOT[l.status] || 'bg-blue-500'} text={l.status === 'rejected' ? 'text-muted-foreground' : ''} />,
    },
    {
      key: 'potential',
      label: 'Potential',
      className: 'w-32',
      sortValue: (l) => ['low', 'medium', 'high'].indexOf(l.potential),
      firstDir: 'desc',
      render: (l) => <span className={`capitalize ${l.potential === 'high' ? 'text-amber-700 font-medium' : 'text-muted-foreground'}`}>{l.potential}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Brand leads</h1>
          <p className="text-sm text-muted-foreground mt-1">Outbound brand acquisition: find and win brands before they self-onboard.</p>
        </div>
        <Button onClick={() => setIsDialogOpen(true)}><Plus className="h-4 w-4 mr-2" />New lead</Button>
      </div>

      <StatTiles
        tiles={[
          { label: 'All leads', value: stats?.total, hint: 'All time', icon: StatTarget, tone: 'neutral', ...tile('all') },
          { label: 'In pipeline', value: stats?.inPipeline, hint: 'Still being worked', icon: StatActivity, tone: 'info', ...tile('pipeline') },
          { label: 'High potential', value: stats?.highPotential, hint: 'Worth prioritising', icon: StatFlame, tone: (stats?.highPotential ?? 0) > 0 ? 'warning' : 'neutral', ...tile('high') },
          { label: 'Live', value: stats?.live, hint: 'Converted to live brands', icon: StatBadgeCheck, tone: 'success', ...tile('live') },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by brand, category or contact…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter by stage"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stages</SelectItem>
              <SelectItem value="pipeline">In pipeline</SelectItem>
              <SelectItem value="high">High potential</SelectItem>
              {PIPELINE_STATUSES.map((st) => <SelectItem key={st} value={st}>{STATUS_LABELS[st]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(l) => l._id}
          loading={loading}
          onRowClick={(l) => navigate(`/brand-leads/${l._id}`)}
          mobileCard={(l) => (
            <div className="px-4 py-3 space-y-1">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium truncate">{l.brandName}</p>
                <DotLabel label={STATUS_LABELS[l.status]} dot={DOT[l.status] || 'bg-blue-500'} className="text-xs" />
              </div>
              <p className="text-xs text-muted-foreground truncate">{l.category || '—'} · {l.contactName || l.contactEmail || 'No contact'}</p>
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <Target className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term ? 'No leads match your search' : 'No brand leads in this view'}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all leads</Button>}
            </div>
          }
        />
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>New Brand Lead</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="brandName">Brand Name</Label>
              <Input
                id="brandName"
                value={formData.brandName}
                onChange={(e) => setFormData({ ...formData, brandName: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="e.g. Fashion, Home, Beauty"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="contactName">Contact Name</Label>
                <Input
                  id="contactName"
                  value={formData.contactName}
                  onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Potential</Label>
                <Select value={formData.potential} onValueChange={(v) => setFormData({ ...formData, potential: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactEmail">Contact Email</Label>
              <Input
                id="contactEmail"
                type="email"
                value={formData.contactEmail}
                onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactPhone">Contact Phone</Label>
              <Input
                id="contactPhone"
                value={formData.contactPhone}
                onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
              />
            </div>
            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Lead</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
