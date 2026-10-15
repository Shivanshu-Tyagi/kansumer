import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useDispatch } from 'react-redux';
import { AppDispatch } from '../store';
import {
  updateBrandLeadThunk, updateBrandLeadStatusThunk, linkBrandLeadThunk, deleteBrandLeadThunk,
  BrandLead, BrandLeadStatus, PIPELINE_STATUSES,
} from '../store/slices/brandLeadSlice';
import { brandLeadAPI, brandAPI } from '../services/api';
import {
  ArrowLeft, Target, Loader2, AlertCircle, Trash2, Link2, Save,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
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

export function BrandLeadDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [lead, setLead] = useState<BrandLead | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    brandName: '', category: '', contactName: '', contactEmail: '', contactPhone: '', notes: '',
    potential: 'medium', priority: 'medium',
  });
  const [saving, setSaving] = useState(false);
  const [brandOptions, setBrandOptions] = useState<{ _id: string; name: string }[]>([]);
  const [selectedBrandId, setSelectedBrandId] = useState('');

  const load = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await brandLeadAPI.getById(id);
      const data = res.data.data;
      setLead(data);
      setForm({
        brandName: data.brandName || '',
        category: data.category || '',
        contactName: data.contactName || '',
        contactEmail: data.contactEmail || '',
        contactPhone: data.contactPhone || '',
        notes: data.notes || '',
        potential: data.potential || 'medium',
        priority: data.priority || 'medium',
      });
    } catch (error) {
      toast.error('Failed to load brand lead');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    brandAPI.getAll().then((res: any) => setBrandOptions(res.data.data || [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSave = async () => {
    if (!id) return;
    try {
      setSaving(true);
      const updated = await dispatch(updateBrandLeadThunk({ id, data: form })).unwrap();
      setLead(updated);
      toast.success('Saved');
    } catch (error: any) {
      toast.error(error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (status: BrandLeadStatus) => {
    if (!id) return;
    try {
      const updated = await dispatch(updateBrandLeadStatusThunk({ id, status })).unwrap();
      setLead(updated);
      toast.success(`Status updated to ${STATUS_LABELS[status]}`);
    } catch (error: any) {
      toast.error(error || 'Failed to update status');
    }
  };

  const handleLink = async () => {
    if (!id || !selectedBrandId) return;
    try {
      const updated = await dispatch(linkBrandLeadThunk({ id, brandId: selectedBrandId })).unwrap();
      setLead(updated);
      toast.success('Linked to the real Brand — this is traceability only, nothing was changed on the Brand itself');
    } catch (error: any) {
      toast.error(error || 'Failed to link');
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    if (!window.confirm('Delete this brand lead? This cannot be undone.')) return;
    await dispatch(deleteBrandLeadThunk(id));
    toast.success('Brand lead deleted');
    navigate('/brand-leads');
  };

  if (loading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-gray-500">Loading brand lead...</p>
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <AlertCircle className="h-12 w-12 text-red-500" />
        <p className="text-lg font-semibold text-gray-900">Brand lead not found</p>
        <Button onClick={() => navigate('/brand-leads')}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate('/brand-leads')} className="h-10 w-10 rounded-xl border-gray-200">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{lead.brandName}</h1>
            <p className="text-sm text-gray-500 mt-1">Brand acquisition lead</p>
          </div>
        </div>
        <Button variant="outline" onClick={handleDelete} className="text-red-600 border-red-200 hover:bg-red-50">
          <Trash2 className="h-4 w-4 mr-2" /> Delete
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-4">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Target className="h-4 w-4 text-blue-600" /> Pipeline Status
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <Badge className="rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
                {STATUS_LABELS[lead.status]}
              </Badge>
              <Select value={lead.status} onValueChange={(v) => handleStatusChange(v as BrandLeadStatus)}>
                <SelectTrigger aria-label="Pipeline status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PIPELINE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30 p-4">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Link2 className="h-4 w-4 text-green-600" /> Link to Brand
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              {lead.linkedBrand ? (
                <p className="text-sm text-gray-700">
                  Linked to <span className="font-semibold text-gray-900">{lead.linkedBrand.name}</span> — this Lead became a real, onboarded brand.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500">
                    Once this contact has signed up as a seller and created their real Brand, link it here for traceability. This is manual — nothing is created or invited automatically.
                  </p>
                  <Select value={selectedBrandId} onValueChange={setSelectedBrandId}>
                    <SelectTrigger aria-label="Select a brand to link"><SelectValue placeholder="Select a brand" /></SelectTrigger>
                    <SelectContent>
                      {brandOptions.map((b) => (
                        <SelectItem key={b._id} value={b._id}>{b.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" onClick={handleLink} disabled={!selectedBrandId} className="w-full">
                    Link
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardContent className="p-8 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="brandName">Brand Name</Label>
                  <Input id="brandName" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <Input id="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contactName">Contact Name</Label>
                  <Input id="contactName" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contactEmail">Contact Email</Label>
                  <Input id="contactEmail" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contactPhone">Contact Phone</Label>
                  <Input id="contactPhone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Potential</Label>
                  <Select value={form.potential} onValueChange={(v) => setForm({ ...form, potential: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Priority</Label>
                  <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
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
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="min-h-[140px]"
                  placeholder="Call notes, negotiation status, samples requested, etc."
                />
              </div>
              <div className="flex justify-end">
                <Button onClick={handleSave} disabled={saving}>
                  <Save className="h-4 w-4 mr-2" /> {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
