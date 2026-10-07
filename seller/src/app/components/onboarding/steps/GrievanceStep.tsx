import React from 'react';
import { Scale } from 'lucide-react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, TextAreaField } from '../FormField';
import { PATTERNS, checkFormat, required, formatAddress, type FieldErrors } from '../../../utils/onboardingUtils';

export function GrievanceStep({ profile, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const g = profile.grievanceOfficer || {};
  const init = () => ({
    name: g.name || '',
    designation: g.designation || '',
    email: g.email || '',
    mobile: g.mobile || '',
    address: g.address || '',
  });
  const [form, setForm] = React.useState(init);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const grievanceKey = JSON.stringify(profile.grievanceOfficer || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grievanceKey]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`grievanceOfficer.${k}`];

  const validate = () => {
    const e: FieldErrors = {};
    e.name = required(form.name);
    e.email = checkFormat(form.email, PATTERNS.email, 'Enter a valid email', true);
    e.mobile = checkFormat(form.mobile, PATTERNS.mobile, 'Enter a valid 10-digit mobile', true);
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const ok = await onSave({ grievanceOfficer: { ...form } });
    if (ok) onNext();
  };

  const useContact = () =>
    setForm((f) => ({
      ...f,
      name: profile.contact?.name || f.name,
      email: profile.contact?.email || f.email,
      mobile: profile.contact?.mobile || f.mobile,
      designation: f.designation || 'Grievance Officer',
      address: f.address || formatAddress(profile.registeredAddress),
    }));

  return (
    <StepShell step="grievanceOfficer" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary/50 px-4 py-3 text-sm text-foreground/80">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>
            Every seller on an e-commerce marketplace must name a <span className="font-medium">Grievance Officer</span> who acknowledges
            consumer complaints within 48 hours and resolves them within one month. These details are shown to customers.
            {!locked && (
              <>
                {' '}
                <button type="button" onClick={useContact} className="font-medium text-[var(--info)] hover:underline">
                  Use my contact details
                </button>
              </>
            )}
          </p>
        </div>
        <FieldGrid>
          <TextField id="go-name" label="Officer Name" required value={form.name} onChange={set('name')} error={err('name')} disabled={locked} />
          <TextField id="go-desig" label="Designation" value={form.designation} onChange={set('designation')} placeholder="Grievance Officer" error={err('designation')} disabled={locked} />
          <TextField id="go-email" label="Email" required type="email" value={form.email} onChange={set('email')} error={err('email')} disabled={locked} />
          <TextField
            id="go-mobile"
            label="Mobile"
            required
            value={form.mobile}
            onChange={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 10))}
            inputMode="numeric"
            maxLength={10}
            error={err('mobile')}
            disabled={locked}
          />
        </FieldGrid>
        <TextAreaField id="go-address" label="Office Address" rows={2} value={form.address} onChange={set('address')} error={err('address')} />
      </div>
    </StepShell>
  );
}
