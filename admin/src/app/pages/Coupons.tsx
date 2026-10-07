import { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, Trash2, Loader2, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { couponAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Card } from '../components/ui/card';

interface Coupon {
  _id: string;
  code: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  startsAt?: string;
  expiresAt: string;
  usageLimit: number;
  usedCount: number;
  perUserLimit: number;
  isActive: boolean;
  seller?: { _id: string; name?: string; businessName?: string } | null;
}

const EMPTY_FORM = {
  code: '',
  description: '',
  discountType: 'percentage' as 'percentage' | 'fixed',
  discountValue: '',
  minOrderAmount: '',
  maxDiscountAmount: '',
  expiresAt: '',
  usageLimit: '100',
  perUserLimit: '1',
};

const toDateInput = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');
const describeDiscount = (c: Coupon) =>
  c.discountType === 'percentage'
    ? `${c.discountValue}% off${c.maxDiscountAmount ? ` (up to ₹${c.maxDiscountAmount.toLocaleString()})` : ''}`
    : `₹${c.discountValue.toLocaleString()} off`;

const apiMessage = (error: any, fallback: string) => {
  const data = error?.response?.data;
  if (data?.errors?.length) return data.errors.map((e: any) => e.message).join(', ');
  return data?.message || fallback;
};

export function Coupons() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Coupon | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await couponAPI.getAll({ limit: 100 });
      setCoupons(res.data.coupons || []);
    } catch (error: any) {
      setLoadError(apiMessage(error, 'Failed to load coupons'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (c: Coupon) => {
    setEditing(c);
    setForm({
      code: c.code,
      description: c.description || '',
      discountType: c.discountType,
      discountValue: String(c.discountValue),
      minOrderAmount: c.minOrderAmount ? String(c.minOrderAmount) : '',
      maxDiscountAmount: c.maxDiscountAmount ? String(c.maxDiscountAmount) : '',
      expiresAt: toDateInput(c.expiresAt),
      usageLimit: String(c.usageLimit),
      perUserLimit: String(c.perUserLimit),
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const discountValue = parseFloat(form.discountValue);
    if (Number.isNaN(discountValue) || discountValue <= 0) return toast.error('Enter the discount value');
    if (form.discountType === 'percentage' && discountValue > 100) return toast.error('A percentage discount cannot exceed 100');
    if (!form.expiresAt) return toast.error('Choose an expiry date');

    const payload: any = {
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue,
      minOrderAmount: form.minOrderAmount ? parseFloat(form.minOrderAmount) : 0,
      // End of the chosen day, so "valid until 30 Sep" includes the 30th
      expiresAt: new Date(`${form.expiresAt}T23:59:59`).toISOString(),
      usageLimit: parseInt(form.usageLimit, 10) || 1,
      perUserLimit: parseInt(form.perUserLimit, 10) || 1,
    };
    if (form.discountType === 'percentage' && form.maxDiscountAmount) payload.maxDiscountAmount = parseFloat(form.maxDiscountAmount);

    setSaving(true);
    try {
      if (editing) {
        await couponAPI.update(editing._id, payload);
        toast.success('Coupon updated');
      } else {
        await couponAPI.create({ ...payload, code: form.code.trim().toUpperCase() });
        toast.success('Coupon created');
      }
      setDialogOpen(false);
      load();
    } catch (error: any) {
      toast.error(apiMessage(error, 'Could not save the coupon'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Coupon) => {
    try {
      await couponAPI.update(c._id, { isActive: !c.isActive });
      setCoupons((prev) => prev.map((x) => (x._id === c._id ? { ...x, isActive: !c.isActive } : x)));
    } catch (error: any) {
      toast.error(apiMessage(error, 'Could not update the coupon'));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await couponAPI.delete(toDelete._id);
      toast.success('Coupon deleted');
      setToDelete(null);
      load();
    } catch (error: any) {
      toast.error(apiMessage(error, 'Could not delete the coupon'));
    }
  };

  const now = Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Coupons</h1>
          <p className="mt-1 text-sm text-gray-500">
            Platform coupons are paid for by the marketplace and apply to the whole cart. Sellers' own promotions are listed
            here too — you can switch them off, but only sellers edit them.
          </p>
        </div>
        <Button onClick={openCreate} className="flex items-center gap-2">
          <Plus className="h-4 w-4" /> New platform coupon
        </Button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {loadError}
        </div>
      )}

      <Card className="overflow-hidden border-gray-200 shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/50">
                  <TableHead className="pl-6">Code</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead>Min order</TableHead>
                  <TableHead>Used</TableHead>
                  <TableHead>Valid until</TableHead>
                  <TableHead>Funded by</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {coupons.map((c) => {
                  const expired = new Date(c.expiresAt).getTime() < now;
                  const platform = !c.seller;
                  return (
                    <TableRow key={c._id}>
                      <TableCell className="pl-6">
                        <p className="font-mono text-sm font-semibold">{c.code}</p>
                        {c.description && <p className="max-w-[220px] truncate text-xs text-gray-500">{c.description}</p>}
                      </TableCell>
                      <TableCell>{describeDiscount(c)}</TableCell>
                      <TableCell>{c.minOrderAmount ? `₹${c.minOrderAmount.toLocaleString()}` : '—'}</TableCell>
                      <TableCell>
                        {c.usedCount} / {c.usageLimit}
                        <p className="text-xs text-gray-500">{c.perUserLimit} per customer</p>
                      </TableCell>
                      <TableCell>
                        {new Date(c.expiresAt).toLocaleDateString()}
                        {expired && <Badge className="ml-2 border-red-200 bg-red-50 text-red-700">Expired</Badge>}
                      </TableCell>
                      <TableCell>
                        {platform ? (
                          <Badge className="border-blue-200 bg-blue-50 text-blue-700">Platform</Badge>
                        ) : (
                          <span className="text-sm">{c.seller?.businessName || c.seller?.name || 'Seller'}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Switch checked={c.isActive} onCheckedChange={() => toggleActive(c)} aria-label={`${c.isActive ? 'Deactivate' : 'Activate'} ${c.code}`} />
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        {platform && (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" aria-label={`Edit ${c.code}`} onClick={() => openEdit(c)}>
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Delete ${c.code}`} onClick={() => setToDelete(c)}>
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {coupons.length === 0 && !loadError && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-16 text-center">
                      <Ticket className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                      <p className="font-medium text-gray-500">No coupons yet</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.code}` : 'New platform coupon'}</DialogTitle>
            <DialogDescription>The marketplace pays for this discount; sellers' payouts are not reduced.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="coupon-code">Code</Label>
              <Input
                id="coupon-code"
                value={form.code}
                disabled={!!editing}
                required
                maxLength={30}
                placeholder="WELCOME10"
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="coupon-desc">Description <span className="font-normal text-gray-400">optional</span></Label>
              <Input id="coupon-desc" value={form.description} maxLength={120} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={form.discountType} onValueChange={(v) => setForm({ ...form, discountType: v as 'percentage' | 'fixed' })}>
                  <SelectTrigger aria-label="Discount type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="fixed">Fixed amount (₹)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="coupon-value">Value {form.discountType === 'percentage' ? '(%)' : '(₹)'}</Label>
                <Input
                  id="coupon-value"
                  type="number"
                  min="0"
                  max={form.discountType === 'percentage' ? 100 : undefined}
                  step="0.01"
                  required
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="coupon-min">Minimum order (₹)</Label>
                <Input id="coupon-min" type="number" min="0" placeholder="0" value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} />
              </div>
              {form.discountType === 'percentage' && (
                <div className="space-y-2">
                  <Label htmlFor="coupon-max">Max discount (₹)</Label>
                  <Input id="coupon-max" type="number" min="0" placeholder="no cap" value={form.maxDiscountAmount} onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })} />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="coupon-expiry">Valid until</Label>
                <Input id="coupon-expiry" type="date" required value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="coupon-limit">Total uses</Label>
                <Input id="coupon-limit" type="number" min="1" required value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="coupon-peruser">Uses per customer</Label>
                <Input id="coupon-peruser" type="number" min="1" required value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create coupon'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {toDelete?.code}?</DialogTitle>
            <DialogDescription>
              Customers will no longer be able to use it. Orders that already used it are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete coupon</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
