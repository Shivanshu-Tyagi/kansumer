import { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, Trash2, Search, X, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { couponAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { StatTiles } from '../components/StatTiles';
import { SimpleDataList, ListColumn } from '../components/SimpleDataList';
import { useScreenStats } from '../hooks/useScreenStats';
import { Ticket as StatTicket, BadgeCheck as StatBadgeCheck, TimerOff as StatTimerOff, Receipt as StatReceipt } from 'lucide-react';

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
  const stats = useScreenStats<{ total: number; activeNow: number; unavailable: number; redemptions: number }>('admin', 'coupons', coupons);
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

  const [filter, setFilter] = useState<'all' | 'active' | 'unavailable' | 'platform' | 'seller'>('all');
  const [search, setSearch] = useState('');
  const unavailable = (c: Coupon) => !c.isActive || new Date(c.expiresAt).getTime() < now || (c.usageLimit > 0 && c.usedCount >= c.usageLimit);
  const FILTERS: Record<string, { label: string; match: (c: Coupon) => boolean }> = {
    all: { label: 'All coupons', match: () => true },
    active: { label: 'Active now', match: (c) => !unavailable(c) },
    unavailable: { label: 'Unavailable', match: unavailable },
    platform: { label: 'Platform-funded', match: (c) => !c.seller },
    seller: { label: 'Seller-funded', match: (c) => !!c.seller },
  };
  const term = search.trim().toLowerCase();
  const rows = coupons.filter((c) => FILTERS[filter].match(c) && (!term || [c.code, c.description, c.seller?.businessName, c.seller?.name].some((v) => String(v || '').toLowerCase().includes(term))));
  const tile = (key: typeof filter) => ({ onClick: () => setFilter(filter === key ? 'all' : key), active: filter === key });

  const columns: ListColumn<Coupon>[] = [
    {
      key: 'code',
      label: 'Coupon',
      sortValue: (c) => c.code,
      render: (c) => (
        <div className="min-w-0">
          <p className="font-mono text-[13px] font-semibold">{c.code}</p>
          <p className="text-xs text-muted-foreground truncate max-w-[240px]">{c.description || (c.seller ? c.seller.businessName || c.seller.name || 'Seller' : 'Platform')}</p>
        </div>
      ),
    },
    { key: 'discount', label: 'Discount', sortValue: (c) => (c.discountType === 'percentage' ? 0 : 1e9) + c.discountValue, firstDir: 'desc', render: (c) => <span className="whitespace-nowrap">{describeDiscount(c)}{c.minOrderAmount ? <span className="block text-xs text-muted-foreground">Min order ₹{c.minOrderAmount.toLocaleString()}</span> : null}</span> },
    {
      key: 'used',
      label: 'Used',
      className: 'w-32',
      sortValue: (c) => c.usedCount,
      firstDir: 'desc',
      render: (c) => <span className="tabular-nums whitespace-nowrap">{c.usedCount} / {c.usageLimit}<span className="block text-xs text-muted-foreground">{c.perUserLimit} per customer</span></span>,
    },
    {
      key: 'expires',
      label: 'Valid until',
      className: 'w-40',
      sortValue: (c) => new Date(c.expiresAt).getTime(),
      render: (c) => {
        const expired = new Date(c.expiresAt).getTime() < now;
        return <span className={`whitespace-nowrap ${expired ? 'text-rose-600' : ''}`}>{new Date(c.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}{expired ? ' · expired' : ''}</span>;
      },
    },
    { key: 'active', label: 'On', className: 'w-20', sortValue: (c) => (c.isActive ? 1 : 0), firstDir: 'desc', render: (c) => <Switch checked={c.isActive} onCheckedChange={() => toggleActive(c)} aria-label={`${c.isActive ? 'Deactivate' : 'Activate'} ${c.code}`} /> },
    {
      key: 'actions',
      label: '',
      className: 'w-28',
      render: (c) =>
        !c.seller ? (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon" aria-label={`Edit ${c.code}`} onClick={() => openEdit(c)}><Edit2 className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" aria-label={`Delete ${c.code}`} onClick={() => setToDelete(c)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
          </div>
        ) : (
          <span className="block text-right text-xs text-muted-foreground">Seller edits</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Coupons</h1>
          <p className="mt-1 text-sm text-muted-foreground">Platform coupons are paid for by the marketplace. Sellers' own promotions are listed too — you can switch them off, but only sellers edit them.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />New platform coupon</Button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{loadError}</div>
      )}

      <StatTiles
        tiles={[
          { label: 'All coupons', value: stats?.total, hint: 'Platform and seller', icon: StatTicket, tone: 'neutral', ...tile('all') },
          { label: 'Active now', value: stats?.activeNow, hint: 'Customers can use these', icon: StatBadgeCheck, tone: 'success', ...tile('active') },
          { label: 'Unavailable', value: stats?.unavailable, hint: 'Off, expired or used up', icon: StatTimerOff, tone: 'neutral', ...tile('unavailable') },
          { label: 'Redemptions', value: stats?.redemptions?.toLocaleString('en-IN'), hint: 'Times used in total', icon: StatReceipt, tone: 'info' },
        ]}
      />

      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by code, description or seller…" className="pl-9 pr-9 h-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>
            )}
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="h-10 md:w-[210px]" aria-label="Filter coupons"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(FILTERS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <SimpleDataList
          rows={rows}
          columns={columns}
          rowKey={(c) => c._id}
          loading={loading}
          mobileCard={(c) => (
            <div className="px-4 py-3 space-y-1">
              <div className="flex items-start justify-between gap-3">
                <p className="font-mono text-[13px] font-semibold">{c.code}</p>
                <Switch checked={c.isActive} onCheckedChange={() => toggleActive(c)} aria-label={`${c.isActive ? 'Deactivate' : 'Activate'} ${c.code}`} />
              </div>
              <p className="text-sm">{describeDiscount(c)}</p>
              <p className="text-xs text-muted-foreground">{c.usedCount} / {c.usageLimit} used · until {new Date(c.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{new Date(c.expiresAt).getTime() < now ? ' (expired)' : ''}</p>
              {!c.seller && (
                <div className="flex gap-1 pt-1">
                  <Button size="sm" variant="outline" onClick={() => openEdit(c)}>Edit</Button>
                  <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setToDelete(c)}>Delete</Button>
                </div>
              )}
            </div>
          )}
          empty={
            <div className="flex flex-col items-center justify-center text-center py-14 px-4">
              <Ticket className="h-9 w-9 text-muted-foreground/50 mb-3" />
              <p className="font-medium">{term || filter !== 'all' ? 'No coupons match' : 'No coupons yet'}</p>
              <p className="text-sm text-muted-foreground mt-1">{term || filter !== 'all' ? 'Try another search or filter.' : 'Create a platform coupon to offer a discount across the marketplace.'}</p>
              {(term || filter !== 'all') && <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearch(''); setFilter('all'); }}>Show all coupons</Button>}
            </div>
          }
        />
      </div>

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
