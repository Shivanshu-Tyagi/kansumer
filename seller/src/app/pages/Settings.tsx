import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import {
  fetchSettings,
  updateShopSettings,
  updateBankDetails,
} from '../store/slices/settingsSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Store, CreditCard, KeyRound, ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { authAPI } from '../services/endpoints';
import { saveTokens } from '../services/api';

export function Settings() {
  const dispatch = useDispatch<AppDispatch>();
  const { shop, bank, loading } = useSelector((state: RootState) => state.settings);

  const [shopForm, setShopForm] = React.useState({
    shopName: '',
    shopDescription: '',
    contactEmail: '',
    contactPhone: '',
    address: '',
  });

  const [bankForm, setBankForm] = React.useState({
    accountHolderName: '',
    accountNumber: '',
    bankName: '',
    ifscCode: '',
  });

  const [pwForm, setPwForm] = React.useState({ current: '', next: '', confirm: '' });
  const [pwSaving, setPwSaving] = React.useState(false);
  const [pwError, setPwError] = React.useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (pwForm.next !== pwForm.confirm) return setPwError('New passwords do not match');
    setPwSaving(true);
    try {
      const res = await authAPI.changePassword(pwForm.current, pwForm.next);
      // This session continues on fresh tokens; every other device is signed out
      saveTokens({ token: res.data.data.token, refreshToken: res.data.data.refreshToken });
      toast.success('Password updated. Other devices have been signed out.');
      setPwForm({ current: '', next: '', confirm: '' });
    } catch (err: any) {
      setPwError(err.response?.data?.message || 'Could not update password');
    } finally {
      setPwSaving(false);
    }
  };

  React.useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  React.useEffect(() => {
    if (shop) {
      setShopForm(shop);
    }
    if (bank) {
      setBankForm(bank);
    }
  }, [shop, bank]);

  const handleShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dispatch(updateShopSettings(shopForm)).unwrap();
      toast.success('Shop settings updated successfully');
    } catch (error) {
      toast.error('Failed to update shop settings');
    }
  };

  const handleBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dispatch(updateBankDetails(bankForm)).unwrap();
      toast.success('Bank details updated successfully');
    } catch (error) {
      toast.error('Failed to update bank details');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-foreground"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold mb-2">Business Settings</h1>
          <p className="text-muted-foreground">Manage your shop and payment settings</p>
        </div>
        <Link
          to="/onboarding"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-foreground/80 hover:bg-secondary/50"
        >
          <ClipboardCheck className="h-4 w-4" /> Full onboarding profile
        </Link>
      </div>

      <Tabs defaultValue="shop" className="w-full">
        <TabsList>
          <TabsTrigger value="shop">Shop Settings</TabsTrigger>
          <TabsTrigger value="bank">Bank Details</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>

        <TabsContent value="shop" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="h-5 w-5" />
                Shop Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleShopSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="shopName">Shop Name *</Label>
                  <Input
                    id="shopName"
                    value={shopForm.shopName}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, shopName: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="shopDescription">Description</Label>
                  <Textarea
                    id="shopDescription"
                    rows={3}
                    value={shopForm.shopDescription}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, shopDescription: e.target.value })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="contactEmail">Contact Email *</Label>
                    <Input
                      id="contactEmail"
                      type="email"
                      value={shopForm.contactEmail}
                      onChange={(e) =>
                        setShopForm({ ...shopForm, contactEmail: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contactPhone">Contact Phone *</Label>
                    <Input
                      id="contactPhone"
                      value={shopForm.contactPhone}
                      onChange={(e) =>
                        setShopForm({ ...shopForm, contactPhone: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Registered Business Address</Label>
                  <Textarea
                    id="address"
                    rows={3}
                    value={shopForm.address}
                    disabled
                    placeholder="Not added yet"
                  />
                  <p className="text-xs text-muted-foreground">
                    Edit this under{' '}
                    <Link to="/onboarding?step=registeredAddress" className="text-[var(--info)] hover:underline">
                      Onboarding → Registered Address
                    </Link>
                    .
                  </p>
                </div>

                <Button type="submit">Save Shop Settings</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bank" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Bank Account Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleBankSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="accountHolderName">Account Holder Name *</Label>
                    <Input
                      id="accountHolderName"
                      value={bankForm.accountHolderName}
                      onChange={(e) =>
                        setBankForm({ ...bankForm, accountHolderName: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="accountNumber">Account Number *</Label>
                    <Input
                      id="accountNumber"
                      value={bankForm.accountNumber}
                      onChange={(e) =>
                        setBankForm({ ...bankForm, accountNumber: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bankName">Bank Name *</Label>
                    <Input
                      id="bankName"
                      value={bankForm.bankName}
                      onChange={(e) =>
                        setBankForm({ ...bankForm, bankName: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ifscCode">IFSC Code *</Label>
                    <Input
                      id="ifscCode"
                      value={bankForm.ifscCode}
                      onChange={(e) =>
                        setBankForm({ ...bankForm, ifscCode: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>

                <Button type="submit">Save Bank Details</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" />
                Change password
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current password</Label>
                  <Input id="currentPassword" type="password" autoComplete="current-password" required
                    value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New password</Label>
                  <Input id="newPassword" type="password" autoComplete="new-password" required minLength={8}
                    value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm new password</Label>
                  <Input id="confirmPassword" type="password" autoComplete="new-password" required
                    value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                </div>
                {pwError && <p role="alert" className="text-sm font-medium text-[var(--destructive)]">{pwError}</p>}
                <Button type="submit" disabled={pwSaving}>{pwSaving ? 'Updating…' : 'Update password'}</Button>
                <p className="text-xs text-muted-foreground">
                  Changing your password signs you out on every other device. Payouts are handled from the{' '}
                  <Link to="/settlement" className="underline">Settlement</Link> page.
                </p>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
