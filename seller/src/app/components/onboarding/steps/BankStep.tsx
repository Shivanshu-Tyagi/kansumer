import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, SelectField, SectionTitle } from '../FormField';
import { DocumentUpload } from '../DocumentUpload';
import { PATTERNS, checkFormat, required, type FieldErrors } from '../../../utils/onboardingUtils';

export function BankStep({ profile, docs, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const b = profile.bank || {};
  const init = () => ({
    accountHolderName: b.accountHolderName || '',
    bankName: b.bankName || '',
    branch: b.branch || '',
    accountNumber: b.accountNumber || '',
    confirmAccountNumber: b.accountNumber || '',
    ifsc: b.ifsc || '',
    accountType: (b.accountType || '') as string,
  });
  const [form, setForm] = React.useState(init);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  // Re-initialise only when saved bank data changes (cheque upload must not wipe fields)
  const bankKey = JSON.stringify(profile.bank || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankKey]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`bank.${k}`];

  const validate = () => {
    const e: FieldErrors = {};
    e.accountHolderName = required(form.accountHolderName);
    e.bankName = required(form.bankName);
    e.accountNumber = checkFormat(form.accountNumber, PATTERNS.accountNumber, 'Account number must be 9–18 digits', true);
    if (!e.accountNumber && form.accountNumber !== form.confirmAccountNumber) e.confirmAccountNumber = 'Account numbers do not match';
    e.ifsc = checkFormat(form.ifsc, PATTERNS.ifsc, 'Enter a valid IFSC (e.g. SBIN0001234)', true);
    e.accountType = required(form.accountType);
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const { confirmAccountNumber, ...bank } = form;
    const ok = await onSave({ bank: bank as any });
    if (ok) onNext();
  };

  const usePanName = () => set('accountHolderName')(profile.tax?.panName || profile.business?.legalName || '');

  return (
    <StepShell step="bank" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      <div className="space-y-6">
        <div className="flex items-start gap-2 rounded-lg border border-[var(--info)]/20 bg-[var(--info)]/5 px-3 py-2 text-xs text-[var(--info)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          Payouts for your orders are settled to this account. The account holder name should match the name on your PAN / business registration.
        </div>

        <SectionTitle>Account</SectionTitle>
        <FieldGrid>
          <TextField
            id="bank-holder"
            label={
              <span className="inline-flex items-center gap-2">
                Account Holder Name
                {(profile.tax?.panName || profile.business?.legalName) && !locked && (
                  <button type="button" onClick={usePanName} className="text-[11px] font-medium text-[var(--info)] hover:underline">
                    use PAN name
                  </button>
                )}
              </span>
            }
            required
            value={form.accountHolderName}
            onChange={set('accountHolderName')}
            error={err('accountHolderName')}
            disabled={locked}
          />
          <SelectField
            id="bank-type"
            label="Account Type"
            required
            value={form.accountType}
            onChange={set('accountType')}
            options={[
              { value: 'current', label: 'Current' },
              { value: 'savings', label: 'Savings' },
            ]}
            error={err('accountType')}
            disabled={locked}
          />
          <TextField
            id="bank-acc"
            label="Account Number"
            required
            type="password"
            value={form.accountNumber}
            onChange={(v) => set('accountNumber')(v.replace(/\D/g, '').slice(0, 18))}
            inputMode="numeric"
            maxLength={18}
            error={err('accountNumber')}
            disabled={locked}
            autoComplete="off"
          />
          <TextField
            id="bank-acc-confirm"
            label="Confirm Account Number"
            required
            value={form.confirmAccountNumber}
            onChange={(v) => set('confirmAccountNumber')(v.replace(/\D/g, '').slice(0, 18))}
            inputMode="numeric"
            maxLength={18}
            error={err('confirmAccountNumber')}
            disabled={locked}
            autoComplete="off"
          />
          <TextField
            id="bank-ifsc"
            label="IFSC Code"
            required
            uppercase
            value={form.ifsc}
            onChange={(v) => set('ifsc')(v.replace(/[^A-Z0-9]/gi, '').slice(0, 11))}
            placeholder="SBIN0001234"
            maxLength={11}
            error={err('ifsc')}
            disabled={locked}
          />
          <TextField id="bank-name" label="Bank Name" required value={form.bankName} onChange={set('bankName')} placeholder="State Bank of India" error={err('bankName')} disabled={locked} />
          <TextField id="bank-branch" label="Branch" value={form.branch} onChange={set('branch')} error={err('branch')} disabled={locked} />
        </FieldGrid>

        <SectionTitle description="A cancelled cheque (or bank passbook / statement header) lets us verify the account before the first payout.">
          Bank Proof
        </SectionTitle>
        <DocumentUpload
          type="cancelledCheque"
          url={docs.documents.cancelledCheque}
          required
          uploading={docs.uploading === 'cancelledCheque'}
          disabled={locked}
          onUpload={(f) => docs.onUpload('cancelledCheque', f)}
          onRemove={() => docs.onRemove('cancelledCheque')}
        />
      </div>
    </StepShell>
  );
}
