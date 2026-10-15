import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { SortHead, useSort } from '../components/SortHeader';
import { AppDispatch, RootState } from '../store';
import { fetchCoupons, createCoupon, toggleCoupon, deleteCoupon } from '../store/slices/couponsSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';
import { Tag, Percent, Plus, Trash2, Loader2 } from 'lucide-react';

const emptyForm = {
  code: '',
  discountType: 'percentage' as 'percentage' | 'fixed',
  discountValue: '',
  minOrderAmount: '',
  maxDiscountAmount: '',
  expiresAt: '',
  usageLimit: '',
  perUserLimit: '1',
};

export function Promotions() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: coupons, loading } = useSelector((state: RootState) => state.coupons);
  const couponSort = useSort(coupons, {
    code: (c: any) => c.code,
    discount: (c: any) => c.discountValue,
    usage: (c: any) => (c.usageLimit ? c.usedCount / c.usageLimit : 0),
    expires: (c: any) => new Date(c.expiresAt).getTime(),
    active: (c: any) => (c.isActive ? 1 : 0),
  }, { discount: 'desc', usage: 'desc', active: 'desc' });
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formData, setFormData] = React.useState(emptyForm);

  React.useEffect(() => {
    dispatch(fetchCoupons());
  }, [dispatch]);

  const activeCount = coupons.filter((c) => c.isActive).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await dispatch(
        createCoupon({
          code: formData.code,
          discountType: formData.discountType,
          discountValue: parseFloat(formData.discountValue),
          minOrderAmount: formData.minOrderAmount ? parseFloat(formData.minOrderAmount) : 0,
          maxDiscountAmount: formData.maxDiscountAmount ? parseFloat(formData.maxDiscountAmount) : undefined,
          expiresAt: formData.expiresAt,
          usageLimit: formData.usageLimit ? parseInt(formData.usageLimit, 10) : 1,
          perUserLimit: formData.perUserLimit ? parseInt(formData.perUserLimit, 10) : 1,
        })
      ).unwrap();

      toast.success('Coupon created — the discount comes out of your own payable, not the platform\'s');
      setFormData(emptyForm);
      setOpen(false);
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to create coupon');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    try {
      await dispatch(toggleCoupon({ id, isActive })).unwrap();
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to update coupon');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await dispatch(deleteCoupon(id)).unwrap();
      toast.success('Coupon deleted');
    } catch (error: any) {
      toast.error(typeof error === 'string' ? error : 'Failed to delete coupon');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold mb-2">Promotions</h1>
          <p className="text-muted-foreground">
            Coupons you fund yourself — the discount reduces only your own payable at checkout, never
            other brands' orders.
          </p>
        </div>
        <Button className="shrink-0" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Coupon
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Coupon</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2 col-span-2">
                  <Label htmlFor="code">Coupon Code *</Label>
                  <Input
                    id="code"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="e.g., DUPERS20"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="type">Discount Type *</Label>
                  <Select
                    value={formData.discountType}
                    onValueChange={(value) => setFormData({ ...formData, discountType: value as 'percentage' | 'fixed' })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage Off</SelectItem>
                      <SelectItem value="fixed">Fixed Amount Off</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="discountValue">
                    Value * {formData.discountType === 'percentage' ? '(%)' : '(₹)'}
                  </Label>
                  <Input
                    id="discountValue"
                    type="number"
                    step="0.01"
                    min="0"
                    max={formData.discountType === 'percentage' ? 100 : undefined}
                    value={formData.discountValue}
                    onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
                    required
                  />
                </div>

                {formData.discountType === 'percentage' && (
                  <div className="space-y-2">
                    <Label htmlFor="maxDiscountAmount">Max Discount (₹)</Label>
                    <Input
                      id="maxDiscountAmount"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.maxDiscountAmount}
                      onChange={(e) => setFormData({ ...formData, maxDiscountAmount: e.target.value })}
                      placeholder="Optional cap"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="minOrderAmount">Min Order Value (₹)</Label>
                  <Input
                    id="minOrderAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.minOrderAmount}
                    onChange={(e) => setFormData({ ...formData, minOrderAmount: e.target.value })}
                    placeholder="Optional"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="expiresAt">Expires On *</Label>
                  <Input
                    id="expiresAt"
                    type="date"
                    value={formData.expiresAt}
                    onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="usageLimit">Total Uses</Label>
                  <Input
                    id="usageLimit"
                    type="number"
                    min="1"
                    value={formData.usageLimit}
                    onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                    placeholder="1"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="perUserLimit">Uses Per Customer</Label>
                  <Input
                    id="perUserLimit"
                    type="number"
                    min="1"
                    value={formData.perUserLimit}
                    onChange={(e) => setFormData({ ...formData, perUserLimit: e.target.value })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Coupon'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--accent-tint)]">
                <Tag className="h-6 w-6 text-[var(--accent)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Active Coupons</p>
                <p className="text-2xl font-semibold">{activeCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--success)]/10">
                <Percent className="h-6 w-6 text-[var(--success)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Redemptions</p>
                <p className="text-2xl font-semibold">
                  {coupons.reduce((sum, c) => sum + c.usedCount, 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border shadow-sm overflow-hidden">
        <CardHeader className="border-b border-border bg-secondary/50">
          <CardTitle className="text-base font-semibold">Your Coupons</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading && coupons.length === 0 ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--info)]" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50 border-border">
                    <SortHead label="Code" sortKey="code" sort={couponSort.sort} onSort={couponSort.toggle} className="font-semibold py-4" />
                    <SortHead label="Discount" sortKey="discount" sort={couponSort.sort} onSort={couponSort.toggle} className="font-semibold" />
                    <SortHead label="Usage" sortKey="usage" sort={couponSort.sort} onSort={couponSort.toggle} className="font-semibold" />
                    <SortHead label="Expires" sortKey="expires" sort={couponSort.sort} onSort={couponSort.toggle} className="font-semibold" />
                    <SortHead label="Active" sortKey="active" sort={couponSort.sort} onSort={couponSort.toggle} className="font-semibold" />
                    <TableHead className="font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {couponSort.rows.map((coupon) => (
                    <TableRow key={coupon._id} className="hover:bg-secondary/50 border-border">
                      <TableCell className="font-mono font-semibold text-foreground">{coupon.code}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {coupon.discountType === 'percentage'
                          ? `${coupon.discountValue}% off${coupon.maxDiscountAmount ? ` (up to ₹${coupon.maxDiscountAmount})` : ''}`
                          : `₹${coupon.discountValue} off`}
                        {coupon.minOrderAmount > 0 && (
                          <span className="text-muted-foreground"> · min ₹{coupon.minOrderAmount}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {coupon.usedCount} / {coupon.usageLimit}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(coupon.expiresAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={coupon.isActive}
                          onCheckedChange={(checked) => handleToggle(coupon._id, checked)}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(coupon._id)}
                          className="text-[var(--destructive)] hover:text-[var(--destructive)] hover:bg-[var(--destructive)]/5"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {coupons.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center">
                        <Tag className="h-8 w-8 text-muted-foreground/60 mx-auto mb-3" />
                        <p className="text-muted-foreground font-medium">No coupons yet</p>
                        <p className="text-sm text-muted-foreground mt-1">Create one to start offering a promotion.</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
