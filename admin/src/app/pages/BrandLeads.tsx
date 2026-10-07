import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { RootState, AppDispatch } from '../store';
import {
  fetchBrandLeads, createBrandLeadThunk, BrandLead, BrandLeadStatus, PIPELINE_STATUSES,
} from '../store/slices/brandLeadSlice';
import { Plus, Target, Loader2, Phone, Mail } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { toast } from 'sonner';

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

const STATUS_VARIANT: Record<BrandLeadStatus, any> = {
  lead: 'secondary',
  contacted: 'secondary',
  interested: 'outline',
  negotiation: 'outline',
  agreement: 'outline',
  documents_pending: 'outline',
  verification: 'outline',
  approved: 'default',
  rejected: 'destructive',
  live: 'default',
};

const POTENTIAL_VARIANT: Record<string, any> = { low: 'secondary', medium: 'outline', high: 'default' };

const emptyForm = { brandName: '', category: '', contactName: '', contactEmail: '', contactPhone: '', potential: 'medium' as const };

export function BrandLeads() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { leads, loading } = useSelector((state: RootState) => state.brandLead);
  const [statusFilter, setStatusFilter] = useState<BrandLeadStatus | 'all'>('all');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    dispatch(fetchBrandLeads(statusFilter === 'all' ? undefined : statusFilter));
  }, [dispatch, statusFilter]);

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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Brand Leads</h1>
          <p className="text-sm text-gray-500 mt-1">
            Outbound brand acquisition — sourcing and negotiating brands before they self-onboard.
          </p>
        </div>
        <Button onClick={() => setIsDialogOpen(true)} className="flex items-center gap-2">
          <Plus className="h-4 w-4" /> New Lead
        </Button>
      </div>

      <div className="w-56">
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as BrandLeadStatus | 'all')}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {PIPELINE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-600" />
              Pipeline
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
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
                <TableHead className="font-semibold">Contact</TableHead>
                <TableHead className="font-semibold">Potential</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leads.map((lead: BrandLead) => (
                <TableRow
                  key={lead._id}
                  onClick={() => navigate(`/brand-leads/${lead._id}`)}
                  className="hover:bg-gray-50/50 transition-colors border-gray-100 cursor-pointer"
                >
                  <TableCell className="py-4">
                    <p className="font-semibold text-gray-900">{lead.brandName}</p>
                    {lead.linkedBrand && (
                      <p className="text-xs text-green-600 font-medium mt-0.5">→ Linked to live brand</p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">{lead.category || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[lead.status]} className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {STATUS_LABELS[lead.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    <div className="space-y-0.5">
                      {lead.contactName && <p className="font-medium text-gray-900">{lead.contactName}</p>}
                      {lead.contactEmail && (
                        <p className="flex items-center gap-1 text-xs text-gray-500"><Mail className="h-3 w-3" /> {lead.contactEmail}</p>
                      )}
                      {lead.contactPhone && (
                        <p className="flex items-center gap-1 text-xs text-gray-500"><Phone className="h-3 w-3" /> {lead.contactPhone}</p>
                      )}
                      {!lead.contactName && !lead.contactEmail && !lead.contactPhone && '—'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={POTENTIAL_VARIANT[lead.potential]} className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {lead.potential}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {leads.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center">
                    <Target className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 font-medium">No brand leads in this view</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
