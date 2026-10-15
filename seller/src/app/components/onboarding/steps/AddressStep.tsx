import React from 'react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, SelectField } from '../FormField';
import { usePincodeLookup } from '../../../hooks/usePincodeLookup';
import { INDIAN_STATES } from '../../../data/onboardingConstants';
import { PATTERNS, checkFormat, required, type FieldErrors } from '../../../utils/onboardingUtils';

export function AddressStep({ profile, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const a = profile.registeredAddress || {};
  const init = () => ({
    line1: a.line1 || '',
    line2: a.line2 || '',
    landmark: a.landmark || '',
    city: a.city || '',
    state: a.state || '',
    pincode: a.pincode || '',
    country: a.country || 'India',
  });
  const [form, setForm] = React.useState(init);
  // Fill city and state from the pincode; the state must be one of the listed names
  const pinTyped = React.useRef(false);
  const pin = usePincodeLookup(form.pincode, (info) => {
    if (!pinTyped.current) return; // a saved address keeps its own wording
    const state = INDIAN_STATES.find((s) => s.toLowerCase() === info.state.toLowerCase());
    setForm((f) => ({ ...f, city: info.city, state: state || f.state }));
  });

  const [errors, setErrors] = React.useState<FieldErrors>({});

  const addressKey = JSON.stringify(profile.registeredAddress || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressKey]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`registeredAddress.${k}`];

  const validate = () => {
    const e: FieldErrors = {};
    e.line1 = required(form.line1);
    e.city = required(form.city);
    e.state = required(form.state);
    e.pincode = checkFormat(form.pincode, PATTERNS.pincode, 'Enter a valid 6-digit pincode', true) || (pin.status === 'invalid' ? pin.message : pin.status === 'checking' ? 'Checking pincode…' : '');
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const ok = await onSave({ registeredAddress: { ...form } });
    if (ok) onNext();
  };

  const useGstAddress = () => {
    const g = profile.tax?.gstRegisteredAddress;
    if (g) set('line1')(g);
  };

  return (
    <StepShell step="registeredAddress" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      <div className="space-y-4">
        <TextField
          id="addr-line1"
          label={
            <span className="inline-flex items-center gap-2">
              Address Line 1
              {profile.tax?.gstRegisteredAddress && !locked && (
                <button type="button" onClick={useGstAddress} className="text-[11px] font-medium text-[var(--info)] hover:underline">
                  use GST address
                </button>
              )}
            </span>
          }
          required
          value={form.line1}
          onChange={set('line1')}
          placeholder="Building / street"
          error={err('line1')}
          disabled={locked}
        />
        <FieldGrid>
          <TextField id="addr-line2" label="Address Line 2" value={form.line2} onChange={set('line2')} placeholder="Area / locality" error={err('line2')} disabled={locked} />
          <TextField id="addr-landmark" label="Landmark" value={form.landmark} onChange={set('landmark')} placeholder="Near…" error={err('landmark')} disabled={locked} />
        </FieldGrid>
        <FieldGrid cols={3}>
          <TextField
            id="addr-pincode"
            label="Pincode"
            required
            value={form.pincode}
            onChange={(v) => { pinTyped.current = true; set('pincode')(v.replace(/\D/g, '').slice(0, 6)); }}
            inputMode="numeric"
            maxLength={6}
            hint={pin.status === 'checking' ? 'Checking pincode…' : pin.status === 'valid' ? 'City and state filled in from the pincode' : undefined}
            error={err('pincode') || (pin.status === 'invalid' ? pin.message : undefined)}
            disabled={locked}
          />
          <TextField id="addr-city" label="City" required value={form.city} onChange={set('city')} error={err('city')} disabled={locked} />
          <SelectField
            id="addr-state"
            label="State / UT"
            required
            value={form.state}
            onChange={set('state')}
            options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
            placeholder="Select state"
            error={err('state')}
            disabled={locked}
          />
        </FieldGrid>
        <FieldGrid cols={3}>
          <TextField id="addr-country" label="Country" value={form.country} onChange={set('country')} disabled />
        </FieldGrid>
      </div>
    </StepShell>
  );
}
