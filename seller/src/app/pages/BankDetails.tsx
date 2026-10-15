import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchSettings, updateBankDetails } from '../store/slices/settingsSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { CreditCard } from 'lucide-react';
import { toast } from 'sonner';

export function BankDetails() {
  const dispatch = useDispatch<AppDispatch>();
  const { bank, loading } = useSelector((state: RootState) => state.settings);

  const [bankForm, setBankForm] = React.useState({
    accountHolderName: '',
    accountNumber: '',
    bankName: '',
    ifscCode: '',
  });

  React.useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  React.useEffect(() => {
    if (bank) {
      setBankForm(bank);
    }
  }, [bank]);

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
      <div>
        <h1 className="text-3xl font-semibold mb-2">Bank Details</h1>
        <p className="text-muted-foreground">Where your payouts from Settlement are sent</p>
      </div>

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
    </div>
  );
}
