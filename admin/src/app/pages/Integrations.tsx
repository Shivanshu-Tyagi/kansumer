import { useEffect, useMemo, useState } from 'react';
import { integrationsAPI } from '../services/api';
import { toast } from 'sonner';
import {
  Mail,
  Loader2,
  Save,
  Send,
  Eye,
  KeyRound,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Truck,
  MessageSquare,
  CreditCard,
  ExternalLink,
  Globe,
  Link2,
  BellRing,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Checkbox } from '../components/ui/checkbox';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

/* ------------------------------------------------------------------ */
/* types (mirror GET /api/integrations/mail)                           */
/* ------------------------------------------------------------------ */

interface CatalogEntry {
  key: string;
  group: 'customer' | 'seller' | 'admin' | 'system';
  locked?: boolean;
  label: string;
  description: string;
  trigger: string;
  subject: string;
  template: string;
  defaultEnabled?: boolean;
}

interface MailSettings {
  provider: string;
  providers: { id: string; name: string; available: boolean; docs?: string }[];
  enabled: boolean;
  host: string;
  fromAddress: string;
  fromName: string;
  adminEmail: string;
  supportEmail: string;
  storefrontUrl: string;
  sellerPortalUrl: string;
  adminUrl: string;
  apiKey: { configured: boolean; hint: string; source: 'database' | 'env' | 'none'; unreadable: boolean };
  ready: boolean;
  notifications: Record<string, boolean>;
  catalog: CatalogEntry[];
  groups: Record<string, { label: string; description: string }>;
  lastTest: { at: string; ok: boolean; message: string; to: string } | null;
  updatedAt: string | null;
}

const HOSTS = [
  { value: 'api.zeptomail.in', label: 'api.zeptomail.in (India)' },
  { value: 'api.zeptomail.com', label: 'api.zeptomail.com (US / global)' },
  { value: 'api.zeptomail.eu', label: 'api.zeptomail.eu (Europe)' },
  { value: 'api.zeptomail.com.au', label: 'api.zeptomail.com.au (Australia)' },
];

const GROUP_ORDER: CatalogEntry['group'][] = ['customer', 'seller', 'admin', 'system'];

type FormState = {
  enabled: boolean;
  apiKey: string;
  host: string;
  fromAddress: string;
  fromName: string;
  adminEmail: string;
  supportEmail: string;
  storefrontUrl: string;
  sellerPortalUrl: string;
  adminUrl: string;
  notifications: Record<string, boolean>;
};

const toForm = (s: MailSettings): FormState => ({
  enabled: s.enabled,
  apiKey: '',
  host: s.host || 'api.zeptomail.in',
  fromAddress: s.fromAddress || '',
  fromName: s.fromName || '',
  adminEmail: s.adminEmail || '',
  supportEmail: s.supportEmail || '',
  storefrontUrl: s.storefrontUrl || '',
  sellerPortalUrl: s.sellerPortalUrl || '',
  adminUrl: s.adminUrl || '',
  notifications: { ...s.notifications },
});

/* ------------------------------------------------------------------ */

export function Integrations() {
  const [settings, setSettings] = useState<MailSettings | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [preview, setPreview] = useState<{ key: string; label: string; subject: string; html: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await integrationsAPI.getMail();
      const data: MailSettings = res.data.data;
      setSettings(data);
      setForm(toForm(data));
      if (!testTo) setTestTo(data.adminEmail || '');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to load integration settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f));

  const toggleNotification = (key: string, value: boolean) =>
    setForm((f) => (f ? { ...f, notifications: { ...f.notifications, [key]: value } } : f));

  const setGroup = (group: string, value: boolean) => {
    if (!settings || !form) return;
    const next = { ...form.notifications };
    settings.catalog.filter((c) => c.group === group).forEach((c) => (next[c.key] = value));
    update({ notifications: next });
  };

  const dirty = useMemo(() => {
    if (!settings || !form) return false;
    const base = toForm(settings);
    return JSON.stringify({ ...base, apiKey: '' }) !== JSON.stringify({ ...form, apiKey: '' }) || form.apiKey.trim() !== '';
  }, [settings, form]);

  const handleSave = async () => {
    if (!form) return;
    if (form.enabled && !form.fromAddress) {
      toast.error('A sender (From) address is required when mail is enabled');
      return;
    }
    if (form.enabled && !form.apiKey.trim() && !settings?.apiKey.configured) {
      toast.error('Add your ZeptoMail API key before enabling mail');
      return;
    }
    setSaving(true);
    try {
      const payload: any = { ...form };
      if (!payload.apiKey.trim()) delete payload.apiKey;
      const res = await integrationsAPI.saveMail(payload);
      const data: MailSettings = res.data.data;
      setSettings(data);
      setForm(toForm(data));
      toast.success('Mail settings saved');
    } catch (error: any) {
      const errors = error.response?.data?.errors;
      toast.error(
        Array.isArray(errors) && errors.length
          ? errors.map((e: any) => `${e.field}: ${e.message}`).join(' · ')
          : error.response?.data?.message || 'Failed to save settings',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testTo) {
      toast.error('Enter an address to send the test email to');
      return;
    }
    if (dirty) {
      toast.error('Save your changes first, then send the test email');
      return;
    }
    setTesting(true);
    try {
      const res = await integrationsAPI.testMail(testTo);
      toast.success(res.data.message || 'Test email sent');
      await load();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Test email failed');
      await load();
    } finally {
      setTesting(false);
    }
  };

  const openPreview = async (entry: CatalogEntry) => {
    setPreviewLoading(entry.key);
    try {
      const res = await integrationsAPI.previewTemplate(entry.key);
      setPreview({ key: entry.key, label: entry.label, subject: res.data.data.subject, html: res.data.data.html });
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Could not render preview');
    } finally {
      setPreviewLoading(null);
    }
  };

  if (loading || !settings || !form) {
    return (
      <div className="h-[60vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const status = !settings.enabled
    ? { label: 'Disabled', className: 'bg-gray-100 text-gray-700 border-gray-200' }
    : settings.ready
      ? { label: 'Active', className: 'bg-green-100 text-green-700 border-green-200' }
      : { label: 'Needs setup', className: 'bg-amber-100 text-amber-700 border-amber-200' };

  const enabledCount = Object.values(form.notifications).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Integrations</h1>
        <p className="text-sm text-gray-500 mt-1">
          Connect third-party services. Credentials are encrypted before they are stored and are never shown again in full.
        </p>
      </div>

      {/* ------------------------------ MAIL ------------------------------ */}
      <Card className="gap-0 border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/40">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  Mail
                  <Badge variant="outline" className={status.className}>{status.label}</Badge>
                </CardTitle>
                <CardDescription className="mt-1">
                  Transactional emails: order updates, seller onboarding and admin alerts.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="mail-enabled" className="text-sm text-gray-600">Send emails</Label>
              <Switch id="mail-enabled" checked={form.enabled} onCheckedChange={(v) => update({ enabled: !!v })} />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-8">
          {/* Provider */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Provider</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {settings.providers.map((p) => {
                const selected = p.id === settings.provider;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-3 flex items-center justify-between ${
                      selected ? 'border-blue-500 bg-blue-50/60' : 'border-gray-200 bg-white'
                    } ${!p.available ? 'opacity-60' : ''}`}
                  >
                    <div>
                      <p className="text-sm font-medium">{p.name}</p>
                      <p className="text-[11px] text-gray-500">{p.available ? (selected ? 'Selected' : 'Available') : 'Coming soon'}</p>
                    </div>
                    {selected && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Credentials */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-blue-600" /> ZeptoMail credentials
              </h3>
              <a
                href="https://www.zoho.com/zeptomail/help/api/email-sending.html"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                ZeptoMail API docs <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="apiKey" className="text-xs font-semibold text-gray-700">
                  Send mail token (API key)
                </Label>
                <Input
                  id="apiKey"
                  type="password"
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={(e) => update({ apiKey: e.target.value })}
                  placeholder={
                    settings.apiKey.configured
                      ? `Saved (${settings.apiKey.hint})${settings.apiKey.source === 'env' ? ' from server .env' : ''} — paste a new key to replace`
                      : 'Paste the Send Mail token from ZeptoMail → Mail Agents → Setup info'
                  }
                />
                {settings.apiKey.unreadable && (
                  <p className="text-xs text-amber-600 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> The saved key can no longer be decrypted (encryption key changed). Paste it again.
                  </p>
                )}
                <p className="text-[11px] text-gray-500">
                  You can paste the token with or without the <code>Zoho-enczapikey</code> prefix. It is encrypted before being saved.
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-700">API host (data centre)</Label>
                <Select value={form.host} onValueChange={(v) => update({ host: v })}>
                  <SelectTrigger><SelectValue placeholder="Select host" /></SelectTrigger>
                  <SelectContent>
                    {HOSTS.map((h) => (
                      <SelectItem key={h.value} value={h.value}>{h.label}</SelectItem>
                    ))}
                    {!HOSTS.some((h) => h.value === form.host) && form.host && (
                      <SelectItem value={form.host}>{form.host}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-gray-500">Must match the region of your ZeptoMail account.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fromName" className="text-xs font-semibold text-gray-700">From name</Label>
                <Input id="fromName" value={form.fromName} onChange={(e) => update({ fromName: e.target.value })} placeholder="KANSUMER" />
                <p className="text-[11px] text-gray-500">Also used as the brand name inside every email.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fromAddress" className="text-xs font-semibold text-gray-700">From address</Label>
                <Input id="fromAddress" type="email" value={form.fromAddress} onChange={(e) => update({ fromAddress: e.target.value })} placeholder="no-reply@yourdomain.com" />
                <p className="text-[11px] text-gray-500">Must belong to a domain verified in ZeptoMail.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="adminEmail" className="text-xs font-semibold text-gray-700">Admin alerts inbox</Label>
                <Input id="adminEmail" type="email" value={form.adminEmail} onChange={(e) => update({ adminEmail: e.target.value })} placeholder="admin@yourdomain.com" />
                <p className="text-[11px] text-gray-500">Receives the “Admin alerts” notifications below.</p>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="supportEmail" className="text-xs font-semibold text-gray-700">Support email (shown in the footer, optional)</Label>
                <Input id="supportEmail" type="email" value={form.supportEmail} onChange={(e) => update({ supportEmail: e.target.value })} placeholder="support@yourdomain.com" />
              </div>
            </div>
          </section>

          {/* Links used inside emails */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-blue-600" /> Links used in emails <span className="text-xs font-normal text-gray-500">(optional — buttons are hidden when empty)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-700">Storefront URL</Label>
                <Input value={form.storefrontUrl} onChange={(e) => update({ storefrontUrl: e.target.value })} placeholder="https://shop.yourdomain.com" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-700">Seller portal URL</Label>
                <Input value={form.sellerPortalUrl} onChange={(e) => update({ sellerPortalUrl: e.target.value })} placeholder="https://seller.yourdomain.com" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-700">Admin panel URL</Label>
                <Input value={form.adminUrl} onChange={(e) => update({ adminUrl: e.target.value })} placeholder="https://admin.yourdomain.com" />
              </div>
            </div>
          </section>

          {/* Notifications */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <BellRing className="h-4 w-4 text-blue-600" /> Notifications
                <span className="text-xs font-normal text-gray-500">{enabledCount} of {settings.catalog.length} enabled</span>
              </h3>
              <p className="text-xs text-gray-500">Tick an email to send it automatically when its trigger happens. Use <em>Preview</em> to see the exact template.</p>
            </div>

            {GROUP_ORDER.map((group) => {
              const entries = settings.catalog.filter((c) => c.group === group);
              if (!entries.length) return null;
              const meta = settings.groups[group];
              const lockedGroup = entries.every((e) => e.locked);
              const allOn = entries.every((e) => form.notifications[e.key]);
              return (
                <div key={group} className="rounded-lg border border-gray-200 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-200">
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{meta?.label || group}</p>
                      <p className="text-[11px] text-gray-500">
                        {meta?.description}
                        {group === 'admin' && !form.adminEmail && (
                          <span className="text-amber-600"> — set an admin alerts inbox above or these will be skipped.</span>
                        )}
                      </p>
                    </div>
                    {lockedGroup ? (
                      <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">Always on</Badge>
                    ) : (
                      <Button type="button" variant="ghost" size="sm" className="text-xs h-7" onClick={() => setGroup(group, !allOn)}>
                        {allOn ? 'Disable all' : 'Enable all'}
                      </Button>
                    )}
                  </div>
                  <ul className="divide-y divide-gray-100">
                    {entries.map((entry) => {
                      const checked = entry.locked ? true : !!form.notifications[entry.key];
                      return (
                        <li key={entry.key} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50/60">
                          <Checkbox
                            id={`n-${entry.key}`}
                            checked={checked}
                            disabled={!!entry.locked}
                            onCheckedChange={(v) => !entry.locked && toggleNotification(entry.key, v === true)}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0">
                            <Label htmlFor={`n-${entry.key}`} className="text-sm font-medium text-gray-900 cursor-pointer">
                              {entry.label}
                            </Label>
                            <p className="text-xs text-gray-600 mt-0.5">{entry.description}</p>
                            <p className="text-[11px] text-gray-400 mt-1">
                              <span className="font-medium text-gray-500">When:</span> {entry.trigger}
                              <span className="mx-1.5">·</span>
                              <span className="font-medium text-gray-500">Template:</span> <code>templates/email/{entry.template}</code>
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs shrink-0"
                            onClick={() => openPreview(entry)}
                            disabled={previewLoading === entry.key}
                          >
                            {previewLoading === entry.key ? <Loader2 className="h-3 w-3 animate-spin" /> : <Eye className="h-3 w-3 mr-1" />}
                            Preview
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </section>

          {/* Actions */}
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-4 border-t border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Input
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@yourdomain.com"
                className="sm:w-72"
              />
              <Button type="button" variant="outline" onClick={handleTest} disabled={testing || !settings.ready}>
                {testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Send test email
              </Button>
              {settings.lastTest && (
                <span className={`text-xs inline-flex items-center gap-1 ${settings.lastTest.ok ? 'text-green-600' : 'text-red-600'}`}>
                  {settings.lastTest.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  Last test {new Date(settings.lastTest.at).toLocaleString('en-IN')}: {settings.lastTest.ok ? 'delivered' : settings.lastTest.message}
                </span>
              )}
            </div>
            <Button type="button" onClick={handleSave} disabled={saving || !dirty} className="px-6">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save changes
            </Button>
          </section>
        </CardContent>
      </Card>

      {/* --------------------------- placeholders --------------------------- */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: Truck, title: 'Shipping', text: 'Shiprocket is configured through the server environment (SHIPROCKET_*).' },
          { icon: MessageSquare, title: 'SMS / WhatsApp', text: 'Order and OTP messages. Coming soon.' },
          { icon: CreditCard, title: 'Payments', text: 'Online payment gateway. Coming soon.' },
        ].map(({ icon: Icon, title, text }) => (
          <Card key={title} className="border-dashed border-gray-200 shadow-none bg-gray-50/40">
            <CardContent className="p-5 flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-500 shrink-0">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                  {title} <Badge variant="outline" className="text-[10px] text-gray-500">Coming soon</Badge>
                </p>
                <p className="text-xs text-gray-500 mt-1">{text}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ----------------------------- preview ----------------------------- */}
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600" /> {preview?.label}
            </DialogTitle>
            <DialogDescription>
              Subject: <span className="font-medium text-gray-800">{preview?.subject}</span>
              <span className="block text-[11px] mt-1">Rendered with sample data. Edit <code>backend/templates/email/</code> to change the design.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-gray-200 overflow-hidden bg-gray-100">
            {preview && (
              <iframe
                title={`Preview of ${preview.label}`}
                srcDoc={preview.html}
                sandbox=""
                className="w-full h-[60vh] bg-white"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
