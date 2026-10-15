import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchSettings, updateSettings } from '../store/slices/settingsSlice';
import { Mail, Loader2, CalendarClock, RotateCcw, ShieldAlert, LifeBuoy } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { toast } from 'sonner';

export function MarketplaceSettings() {
  const dispatch = useDispatch<AppDispatch>();
  const { settings, loading, saving } = useSelector((state: RootState) => state.settings);
  const [cycleDaysInput, setCycleDaysInput] = useState('');
  const [returnHoursInput, setReturnHoursInput] = useState('');
  const [ticketHoursInput, setTicketHoursInput] = useState('');
  const [refundHoursInput, setRefundHoursInput] = useState('');
  const [alertThresholdInput, setAlertThresholdInput] = useState('');
  const [flagThresholdInput, setFlagThresholdInput] = useState('');
  const [supportEmailInput, setSupportEmailInput] = useState('');

  useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  useEffect(() => {
    if (settings) {
      setCycleDaysInput(String(settings.settlementCycleDays));
      setReturnHoursInput(String(settings.returnResponseHours));
      setTicketHoursInput(String(settings.ticketFirstResponseHours ?? 24));
      setRefundHoursInput(String(settings.refundResponseHours));
      setAlertThresholdInput(String(settings.slaViolationsBeforeAdminAlert));
      setFlagThresholdInput(String(settings.slaViolationsBeforeFlag));
      setSupportEmailInput(settings.supportEmail || '');
    }
  }, [settings]);

  const cycleDaysValue = parseInt(cycleDaysInput, 10);
  const cycleDaysValid = Number.isInteger(cycleDaysValue) && cycleDaysValue >= 0 && cycleDaysValue <= 90;
  const ticketHoursValue = parseInt(ticketHoursInput, 10);
  const ticketHoursValid = Number.isInteger(ticketHoursValue) && ticketHoursValue >= 1 && ticketHoursValue <= 336;
  const returnHoursValue = parseInt(returnHoursInput, 10);
  const returnHoursValid = Number.isInteger(returnHoursValue) && returnHoursValue >= 1 && returnHoursValue <= 336;
  const refundHoursValue = parseInt(refundHoursInput, 10);
  const refundHoursValid = Number.isInteger(refundHoursValue) && refundHoursValue >= 1 && refundHoursValue <= 336;
  const alertThresholdValue = parseInt(alertThresholdInput, 10);
  const alertThresholdValid = Number.isInteger(alertThresholdValue) && alertThresholdValue >= 1 && alertThresholdValue <= 100;
  const flagThresholdValue = parseInt(flagThresholdInput, 10);
  const flagThresholdValid = Number.isInteger(flagThresholdValue) && flagThresholdValue >= 1 && flagThresholdValue <= 100;

  const supportEmailValid = supportEmailInput.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmailInput.trim());

  const isDirty =
    !!settings &&
    ((supportEmailValid && supportEmailInput.trim() !== (settings.supportEmail || '')) ||
      (cycleDaysValid && cycleDaysValue !== settings.settlementCycleDays) ||
      (ticketHoursValid && ticketHoursValue !== (settings.ticketFirstResponseHours ?? 24)) ||
      (returnHoursValid && returnHoursValue !== settings.returnResponseHours) ||
      (refundHoursValid && refundHoursValue !== settings.refundResponseHours) ||
      (alertThresholdValid && alertThresholdValue !== settings.slaViolationsBeforeAdminAlert) ||
      (flagThresholdValid && flagThresholdValue !== settings.slaViolationsBeforeFlag));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleDaysValid) {
      toast.error('Settlement cycle must be a whole number of days between 0 and 90');
      return;
    }
    if (!ticketHoursValid) {
      toast.error('Ticket first-reply target must be a whole number of hours between 1 and 336');
      return;
    }
    if (!returnHoursValid) {
      toast.error('Return response window must be a whole number of hours between 1 and 336');
      return;
    }
    if (!refundHoursValid) {
      toast.error('Refund response window must be a whole number of hours between 1 and 336');
      return;
    }
    if (!alertThresholdValid) {
      toast.error('Admin alert threshold must be a whole number between 1 and 100');
      return;
    }
    if (!flagThresholdValid) {
      toast.error('Flag-for-review threshold must be a whole number between 1 and 100');
      return;
    }
    if (!supportEmailValid) {
      toast.error('Support email must be a valid email address');
      return;
    }
    try {
      await dispatch(
        updateSettings({
          supportEmail: supportEmailInput.trim(),
          settlementCycleDays: cycleDaysValue,
          ticketFirstResponseHours: ticketHoursValue,
          returnResponseHours: returnHoursValue,
          refundResponseHours: refundHoursValue,
          slaViolationsBeforeAdminAlert: alertThresholdValue,
          slaViolationsBeforeFlag: flagThresholdValue,
        }),
      ).unwrap();
      toast.success('Marketplace settings updated');
    } catch (error: any) {
      toast.error(error || 'Failed to update settings');
    }
  };

  if (loading && !settings) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Marketplace Settings</h1>
        <p className="text-sm text-gray-500 mt-1">
          Business rules that apply platform-wide. More rules (dispatch SLA, return window, low-stock
          threshold...) will land here as the marketplace grows.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="gap-0 border-gray-200 shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-600" />
              Settlement Cycle
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-gray-500">
              How many days a seller's earnings sit after delivery — a holdback in case of returns or
              disputes — before they're eligible for payout. Runs when you trigger a settlement cycle from
              the Settlements page, not automatically.
            </p>

            <div className="space-y-2 max-w-xs">
              <Label htmlFor="cycleDays">Holdback Period</Label>
              <div className="relative">
                <Input
                  id="cycleDays"
                  type="number"
                  step="1"
                  min="0"
                  max="90"
                  value={cycleDaysInput}
                  onChange={(e) => setCycleDaysInput(e.target.value)}
                  className="pr-14"
                  required
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">days</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 border-gray-200 shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-blue-600" />
              Seller Support Tickets
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-gray-500">
              How long a seller's new ticket (or a reopened one) can wait for the team's first reply before it
              shows as overdue in the Seller Tickets queue and on the dashboard.
            </p>
            <div className="space-y-2 max-w-xs">
              <Label htmlFor="ticketHours">First-reply target</Label>
              <div className="relative">
                <Input
                  id="ticketHours"
                  type="number"
                  step="1"
                  min="1"
                  max="336"
                  value={ticketHoursInput}
                  onChange={(e) => setTicketHoursInput(e.target.value)}
                  className="pr-14"
                  required
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">hours</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 border-gray-200 shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-blue-600" />
              Return &amp; Refund SLA Enforcement
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-gray-500">
              An hourly job checks for two things: a return request still waiting on the seller's
              approve/reject decision, and a return that's been received and inspected but not yet refunded.
              Each case gets exactly one reminder email — the seller for the first, admin for the second —
              never repeated for the same case. The "Overdue only" flag on the Returns page still updates
              live and independently of these emails.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
              <div className="space-y-2">
                <Label htmlFor="returnHours">Seller response window</Label>
                <div className="relative">
                  <Input
                    id="returnHours"
                    type="number"
                    step="1"
                    min="1"
                    max="336"
                    value={returnHoursInput}
                    onChange={(e) => setReturnHoursInput(e.target.value)}
                    className="pr-14"
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">hours</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="refundHours">Refund processing window</Label>
                <div className="relative">
                  <Input
                    id="refundHours"
                    type="number"
                    step="1"
                    min="1"
                    max="336"
                    value={refundHoursInput}
                    onChange={(e) => setRefundHoursInput(e.target.value)}
                    className="pr-14"
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">hours</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 border-gray-200 shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-blue-600" />
              Dispatch SLA Enforcement
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-gray-500">
              An hourly job checks every seller order still awaiting dispatch past its deadline. The seller
              is emailed on every violation. These thresholds control when admin gets pulled in — an alert
              email, and then a "flagged for review" mark on the seller's account for admin to act on
              manually. Nothing here suspends a seller automatically.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
              <div className="space-y-2">
                <Label htmlFor="alertThreshold">Violations before admin alert</Label>
                <Input
                  id="alertThreshold"
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  value={alertThresholdInput}
                  onChange={(e) => setAlertThresholdInput(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="flagThreshold">Violations before flagging seller</Label>
                <Input
                  id="flagThreshold"
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  value={flagThresholdInput}
                  onChange={(e) => setFlagThresholdInput(e.target.value)}
                  required
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 border-gray-200 shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Mail className="h-4 w-4 text-blue-600" />
              Customer Support Contact
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-2">
            <Label htmlFor="supportEmail">Support email</Label>
            <Input
              id="supportEmail"
              type="email"
              maxLength={120}
              placeholder="support@yourdomain.com"
              value={supportEmailInput}
              onChange={(e) => setSupportEmailInput(e.target.value)}
            />
            <p className="text-xs text-gray-500">
              Shown on the storefront's Contact, Terms and Privacy pages. Leave empty and the storefront shows
              no address at all (customers are pointed to the in-app Help instead) — nothing is invented.
            </p>
          </CardContent>
        </Card>

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={saving || !isDirty}>
            {saving ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Saving...
              </span>
            ) : (
              'Save Settings'
            )}
          </Button>
          {settings?.updatedAt && (
            <p className="text-xs text-gray-400">
              Last updated {new Date(settings.updatedAt).toLocaleString()}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
