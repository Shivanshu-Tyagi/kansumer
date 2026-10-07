import React from 'react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField } from '../FormField';
import { PATTERNS, checkFormat, required, compact, type FieldErrors } from '../../../utils/onboardingUtils';

export function ContactStep({ profile, fieldErrors, saving, onSave, onNext, locked }: StepProps) {
  const [form, setForm] = React.useState({
    name: profile.contact?.name || '',
    mobile: profile.contact?.mobile || '',
    alternateMobile: profile.contact?.alternateMobile || '',
    email: profile.contact?.email || '',
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});

  // Re-initialise only when the saved contact data actually changes (not on every
  // profile refresh, e.g. after a document upload elsewhere on the page)
  const contactKey = JSON.stringify(profile.contact || null);
  React.useEffect(() => {
    setForm({
      name: profile.contact?.name || '',
      mobile: profile.contact?.mobile || '',
      alternateMobile: profile.contact?.alternateMobile || '',
      email: profile.contact?.email || '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactKey]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`contact.${k}`];

  const validate = () => {
    const e: FieldErrors = {};
    e.name = required(form.name);
    e.mobile = checkFormat(form.mobile, PATTERNS.mobile, 'Enter a valid 10-digit mobile number', true);
    e.alternateMobile = checkFormat(form.alternateMobile, PATTERNS.mobile, 'Enter a valid 10-digit mobile number');
    e.email = checkFormat(form.email, PATTERNS.email, 'Enter a valid email address', true);
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const ok = await onSave({ contact: compact(form) });
    if (ok) onNext();
  };

  return (
    <StepShell step="contact" onPrimary={locked ? undefined : submit} saving={saving}>
      <FieldGrid>
        <TextField
          id="contact-name"
          label="Seller / Contact Name"
          required
          value={form.name}
          onChange={set('name')}
          placeholder="Full name of the primary contact"
          error={err('name')}
          disabled={locked}
          autoComplete="name"
        />
        <TextField
          id="contact-email"
          label="Email Address"
          required
          type="email"
          value={form.email}
          onChange={set('email')}
          placeholder="you@business.com"
          error={err('email')}
          hint="Order and payout notifications go here"
          disabled={locked}
          autoComplete="email"
        />
        <TextField
          id="contact-mobile"
          label="Mobile Number"
          required
          value={form.mobile}
          onChange={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 10))}
          placeholder="10-digit mobile number"
          inputMode="numeric"
          maxLength={10}
          error={err('mobile')}
          hint="Used for OTP and pickup coordination"
          disabled={locked}
          autoComplete="tel"
        />
        <TextField
          id="contact-alt-mobile"
          label="Alternate Mobile"
          value={form.alternateMobile}
          onChange={(v) => set('alternateMobile')(v.replace(/\D/g, '').slice(0, 10))}
          placeholder="Optional"
          inputMode="numeric"
          maxLength={10}
          error={err('alternateMobile')}
          disabled={locked}
        />
      </FieldGrid>
    </StepShell>
  );
}
