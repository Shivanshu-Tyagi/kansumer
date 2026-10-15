import React from 'react';
import { FileSignature, CheckCircle2 } from 'lucide-react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, TextAreaField, SectionTitle } from '../FormField';
import { WEEK_DAYS } from '../../../data/onboardingConstants';
import { PATTERNS, checkFormat, type FieldErrors } from '../../../utils/onboardingUtils';
import { Checkbox } from '../../ui/checkbox';
import { cn } from '../../ui/utils';

const AGREEMENT_VERSION = '1.0';

const AGREEMENT_POINTS = [
  'I confirm that the business, tax and bank details provided are true, and that I am authorized to sell the products I list.',
  'I will dispatch orders within the committed dispatch SLA and honour the return window declared below.',
  'I will issue GST-compliant invoices where applicable and pay all taxes due on my sales.',
  'I will not list counterfeit, prohibited or restricted products and will comply with KANSUMER\'s listing policies.',
  'KANSUMER may deduct shipping and other agreed charges before settling payouts to my registered bank account.',
  'KANSUMER may suspend the account for policy violations, fraud, or repeated SLA breaches.',
];

export function AgreementStep({ profile, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const a = profile.agreement || {};
  const s = a.sla || {};
  const init = () => ({
    acceptedTerms: !!a.acceptedTerms,
    acceptedSellerAgreement: !!a.acceptedSellerAgreement,
    dispatchTimeDays: s.dispatchTimeDays ?? 2,
    returnWindowDays: s.returnWindowDays ?? 7,
    freeDelivery: !!s.freeDelivery?.enabled,
    freeDeliveryMin: s.freeDelivery?.minOrderAmount ? String(s.freeDelivery.minOrderAmount) : '',
    workingDays: s.workingDays && s.workingDays.length ? s.workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    returnPolicy: s.returnPolicy || '',
    supportEmail: s.supportEmail || '',
    supportPhone: s.supportPhone || '',
  });
  const [form, setForm] = React.useState(init);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const agreementKey = JSON.stringify(profile.agreement || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agreementKey]);

  const set = (k: keyof typeof form) => (v: any) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`agreement.${k}`] || fieldErrors[`agreement.sla.${k}`];
  const toggleDay = (d: string) =>
    setForm((f) => ({
      ...f,
      workingDays: f.workingDays.includes(d) ? f.workingDays.filter((x) => x !== d) : [...f.workingDays, d],
    }));

  const validate = () => {
    const e: FieldErrors = {};
    if (!form.acceptedTerms) e.acceptedTerms = 'You must accept the Terms of Use';
    if (!form.acceptedSellerAgreement) e.acceptedSellerAgreement = 'You must accept the Seller Agreement';
    if (form.dispatchTimeDays === null || form.dispatchTimeDays === undefined || Number.isNaN(form.dispatchTimeDays) || form.dispatchTimeDays < 0 || form.dispatchTimeDays > 30)
      e.dispatchTimeDays = 'Enter 0–30 days';
    if (form.returnWindowDays === null || form.returnWindowDays === undefined || Number.isNaN(form.returnWindowDays) || form.returnWindowDays < 0 || form.returnWindowDays > 90)
      e.returnWindowDays = 'Enter 0–90 days';
    if (form.freeDelivery && !(Number(form.freeDeliveryMin) > 0)) e.freeDeliveryMin = 'Enter the order amount from which delivery is free';
    if (form.workingDays.length === 0) e.workingDays = 'Select at least one working day';
    e.supportEmail = checkFormat(form.supportEmail, PATTERNS.email, 'Enter a valid email');
    e.supportPhone = checkFormat(form.supportPhone, PATTERNS.mobile, 'Enter a valid 10-digit mobile');
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const ok = await onSave({
      agreement: {
        acceptedTerms: form.acceptedTerms,
        acceptedSellerAgreement: form.acceptedSellerAgreement,
        acceptedVersion: AGREEMENT_VERSION,
        sla: {
          dispatchTimeDays: Number(form.dispatchTimeDays),
          returnWindowDays: Number(form.returnWindowDays),
          workingDays: form.workingDays,
          freeDelivery: { enabled: form.freeDelivery, minOrderAmount: form.freeDelivery ? Number(form.freeDeliveryMin) : 0 },
          returnPolicy: form.returnPolicy,
          supportEmail: form.supportEmail,
          supportPhone: form.supportPhone,
        },
      },
    });
    if (ok) onNext();
  };

  return (
    <StepShell step="agreement" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      <div className="space-y-6">
        <SectionTitle description="Commitments shown to buyers on your product pages.">Service Level (SLA)</SectionTitle>
        <FieldGrid cols={2}>
          <TextField
            id="sla-dispatch"
            label="Dispatch time (days)"
            required
            type="number"
            value={String(form.dispatchTimeDays)}
            onChange={(v) => set('dispatchTimeDays')(v === '' ? ('' as any) : Number(v))}
            hint="Working days from order to handover to courier"
            error={err('dispatchTimeDays')}
            disabled={locked}
          />
          <TextField
            id="sla-return"
            label="Return window (days)"
            required
            type="number"
            value={String(form.returnWindowDays)}
            onChange={(v) => set('returnWindowDays')(v === '' ? ('' as any) : Number(v))}
            hint="Days after delivery a buyer can request a return (0 = non-returnable)"
            error={err('returnWindowDays')}
            disabled={locked}
          />
        </FieldGrid>
        <div className="rounded-lg border p-4 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox checked={form.freeDelivery} onCheckedChange={(v) => set('freeDelivery')(v === true)} disabled={locked} className="mt-0.5" />
            <span>
              <span className="block text-sm font-medium">Offer free delivery on larger orders</span>
              <span className="block text-xs text-muted-foreground">Customers are told when they are close to it. It applies when your items in the cart reach the amount below; a cart with several sellers is free only if all of them offer it.</span>
            </span>
          </label>
          {form.freeDelivery && (
            <FieldGrid cols={2}>
              <TextField
                id="sla-free-delivery"
                label="Free delivery on and above (₹)"
                required
                type="number"
                value={form.freeDeliveryMin}
                onChange={(v) => set('freeDeliveryMin')(v)}
                hint="Value of your items in the order"
                error={err('freeDeliveryMin')}
                disabled={locked}
              />
            </FieldGrid>
          )}
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">
            Working days <span className="text-[var(--destructive)]">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((d) => {
              const on = form.workingDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={locked}
                  onClick={() => toggleDay(d)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    on ? 'border-[var(--info)] bg-[var(--info)] text-white' : 'border-border bg-white text-foreground/80 hover:bg-secondary/50',
                  )}
                  aria-pressed={on}
                >
                  {d}
                </button>
              );
            })}
          </div>
          {err('workingDays') && <p className="text-xs text-[var(--destructive)]">{err('workingDays')}</p>}
        </div>
        <TextAreaField
          id="sla-return-policy"
          label="Return / refund policy"
          rows={3}
          value={form.returnPolicy}
          onChange={set('returnPolicy')}
          placeholder="e.g. Unused items in original packaging accepted within the return window; refunds processed within 5–7 days of pickup."
          error={err('returnPolicy')}
        />
        <FieldGrid>
          <TextField id="sla-email" label="Customer support email" type="email" value={form.supportEmail} onChange={set('supportEmail')} error={err('supportEmail')} disabled={locked} />
          <TextField
            id="sla-phone"
            label="Customer support phone"
            value={form.supportPhone}
            onChange={(v) => set('supportPhone')(v.replace(/\D/g, '').slice(0, 10))}
            inputMode="numeric"
            maxLength={10}
            error={err('supportPhone')}
            disabled={locked}
          />
        </FieldGrid>

        <SectionTitle description={`Seller Agreement v${AGREEMENT_VERSION}. Your acceptance is recorded with a timestamp.`}>
          Seller Agreement
        </SectionTitle>
        <div className="rounded-xl border border-border bg-secondary/50 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileSignature className="h-4 w-4" /> Key terms
          </div>
          <ul className="space-y-2">
            {AGREEMENT_POINTS.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-foreground/80">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          {a.acceptedAt && (
            <p className="mt-3 text-xs text-[var(--success)]">
              Accepted on {new Date(a.acceptedAt).toLocaleString()} (v{a.acceptedVersion || AGREEMENT_VERSION})
            </p>
          )}
        </div>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox checked={form.acceptedTerms} onCheckedChange={(c) => set('acceptedTerms')(!!c)} disabled={locked} className="mt-0.5" />
            <span>
              I have read and accept the KANSUMER <span className="font-medium text-[var(--info)]">Terms of Use</span> and{' '}
              <span className="font-medium text-[var(--info)]">Privacy Policy</span>.
              {err('acceptedTerms') && <span className="block text-xs text-[var(--destructive)]">{err('acceptedTerms')}</span>}
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox
              checked={form.acceptedSellerAgreement}
              onCheckedChange={(c) => set('acceptedSellerAgreement')(!!c)}
              disabled={locked}
              className="mt-0.5"
            />
            <span>
              I accept the <span className="font-medium text-[var(--info)]">Seller Agreement</span> and the SLA commitments declared above, on
              behalf of <span className="font-medium">{profile.business?.legalName || 'my business'}</span>.
              {err('acceptedSellerAgreement') && <span className="block text-xs text-[var(--destructive)]">{err('acceptedSellerAgreement')}</span>}
            </span>
          </label>
        </div>
      </div>
    </StepShell>
  );
}
