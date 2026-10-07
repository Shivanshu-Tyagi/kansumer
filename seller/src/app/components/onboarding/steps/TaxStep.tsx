import React from 'react';
import { Info } from 'lucide-react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, TextAreaField, SectionTitle } from '../FormField';
import { DocumentUpload } from '../DocumentUpload';
import { Checkbox } from '../../ui/checkbox';
import { PATTERNS, checkFormat, required, type FieldErrors } from '../../../utils/onboardingUtils';

const MULTI = ['partnership', 'llp', 'private_limited', 'public_limited'];

export function TaxStep({ profile, docs, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const t = profile.tax || {};
  const bizType = profile.business?.type || '';
  const needsBusinessPan = MULTI.includes(bizType);

  const init = () => ({
    gstin: t.gstin || '',
    gstRegisteredName: t.gstRegisteredName || '',
    gstRegisteredAddress: t.gstRegisteredAddress || '',
    gstExempt: !!t.gstExempt,
    gstExemptReason: t.gstExemptReason || '',
    pan: t.pan || '',
    panName: t.panName || '',
    businessPan: t.businessPan || '',
  });
  const [form, setForm] = React.useState(init);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  // Re-initialise only when the saved tax data actually changes (document uploads
  // refresh the profile but must not wipe unsaved fields)
  const taxKey = JSON.stringify(profile.tax || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxKey]);

  const set = (k: keyof typeof form) => (v: any) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[`tax.${k}`];

  // PAN embedded in GSTIN (chars 3-12) should match the PAN entered
  const gstPan = form.gstin.length >= 12 ? form.gstin.slice(2, 12) : '';
  const panMismatch =
    !form.gstExempt && gstPan && form.pan && form.businessPan
      ? gstPan !== form.pan && gstPan !== form.businessPan
      : !form.gstExempt && gstPan && form.pan && !needsBusinessPan
        ? gstPan !== form.pan
        : false;

  const validate = () => {
    const e: FieldErrors = {};
    e.pan = checkFormat(form.pan, PATTERNS.pan, 'Enter a valid PAN (e.g. ABCDE1234F)', true);
    e.panName = required(form.panName);
    if (form.gstExempt) {
      e.gstExemptReason = required(form.gstExemptReason);
      e.gstin = checkFormat(form.gstin, PATTERNS.gstin, 'Enter a valid 15-character GSTIN');
    } else {
      e.gstin = checkFormat(form.gstin, PATTERNS.gstin, 'Enter a valid 15-character GSTIN', true);
      e.gstRegisteredName = required(form.gstRegisteredName);
      e.gstRegisteredAddress = required(form.gstRegisteredAddress);
    }
    e.businessPan = checkFormat(form.businessPan, PATTERNS.pan, 'Enter a valid PAN', needsBusinessPan);
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const ok = await onSave({ tax: { ...form } });
    if (ok) onNext();
  };

  const copyLegalName = () => set('gstRegisteredName')(profile.business?.legalName || '');

  return (
    <StepShell step="tax" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      <div className="space-y-6">
        {/* GST */}
        <div className="flex items-start justify-between gap-4">
          <SectionTitle description="GSTIN is mandatory for most categories. Tick the box only if you sell exclusively GST-exempt goods (e.g. books, unbranded food).">
            GST Details
          </SectionTitle>
          <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
            <Checkbox
              checked={form.gstExempt}
              onCheckedChange={(c) => set('gstExempt')(!!c)}
              disabled={locked}
              id="gst-exempt"
            />
            <span>I sell only GST-exempt products</span>
          </label>
        </div>

        {form.gstExempt ? (
          <TextAreaField
            id="gst-exempt-reason"
            label="Reason / categories you sell"
            required
            rows={2}
            value={form.gstExemptReason}
            onChange={set('gstExemptReason')}
            placeholder="e.g. Unbranded handloom textiles, printed books"
            error={err('gstExemptReason')}
          />
        ) : (
          <>
            <FieldGrid>
              <TextField
                id="gstin"
                label="GSTIN"
                required
                uppercase
                value={form.gstin}
                onChange={(v) => set('gstin')(v.replace(/[^A-Z0-9]/gi, '').slice(0, 15))}
                placeholder="22AAAAA0000A1Z5"
                maxLength={15}
                error={err('gstin')}
                hint="15-character GST identification number"
                disabled={locked}
              />
              <TextField
                id="gst-name"
                label={
                  <span className="inline-flex items-center gap-2">
                    GST Registered Business Name
                    {profile.business?.legalName && !locked && (
                      <button type="button" onClick={copyLegalName} className="text-[11px] font-medium text-[var(--info)] hover:underline">
                        use legal name
                      </button>
                    )}
                  </span>
                }
                required
                value={form.gstRegisteredName}
                onChange={set('gstRegisteredName')}
                error={err('gstRegisteredName')}
                disabled={locked}
              />
            </FieldGrid>
            <TextAreaField
              id="gst-address"
              label="GST Registered Address"
              required
              rows={2}
              value={form.gstRegisteredAddress}
              onChange={set('gstRegisteredAddress')}
              placeholder="Principal place of business as on the GST certificate"
              error={err('gstRegisteredAddress')}
            />
            <DocumentUpload
              type="gstCertificate"
              url={docs.documents.gstCertificate}
              required
              uploading={docs.uploading === 'gstCertificate'}
              disabled={locked}
              onUpload={(f) => docs.onUpload('gstCertificate', f)}
              onRemove={() => docs.onRemove('gstCertificate')}
            />
          </>
        )}

        {/* PAN */}
        <SectionTitle description={bizType === 'individual' || bizType === 'proprietorship' || !bizType ? 'PAN of the seller / proprietor.' : 'PAN of the authorized person plus the PAN of the firm / company.'}>
          PAN Details
        </SectionTitle>
        <FieldGrid>
          <TextField
            id="pan"
            label="Seller PAN"
            required
            uppercase
            value={form.pan}
            onChange={(v) => set('pan')(v.replace(/[^A-Z0-9]/gi, '').slice(0, 10))}
            placeholder="ABCDE1234F"
            maxLength={10}
            error={err('pan')}
            disabled={locked}
          />
          <TextField id="pan-name" label="Name as on PAN" required value={form.panName} onChange={set('panName')} error={err('panName')} disabled={locked} />
          <TextField
            id="business-pan"
            label="Business PAN"
            required={needsBusinessPan}
            uppercase
            value={form.businessPan}
            onChange={(v) => set('businessPan')(v.replace(/[^A-Z0-9]/gi, '').slice(0, 10))}
            placeholder="ABCDE1234F"
            maxLength={10}
            hint={needsBusinessPan ? 'PAN of the firm / LLP / company' : 'Only if your business has a separate PAN'}
            error={err('businessPan')}
            disabled={locked}
          />
        </FieldGrid>
        {panMismatch && (
          <div className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning)]/5 px-3 py-2 text-xs text-[var(--warning)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            The PAN embedded in your GSTIN (<span className="font-mono font-semibold">{gstPan}</span>) doesn't match the PAN entered. Double-check before continuing — mismatches delay verification.
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <DocumentUpload
            type="panDocument"
            url={docs.documents.panDocument}
            required
            uploading={docs.uploading === 'panDocument'}
            disabled={locked}
            onUpload={(f) => docs.onUpload('panDocument', f)}
            onRemove={() => docs.onRemove('panDocument')}
          />
          {(needsBusinessPan || form.businessPan) && (
            <DocumentUpload
              type="businessPanDocument"
              url={docs.documents.businessPanDocument}
              uploading={docs.uploading === 'businessPanDocument'}
              disabled={locked}
              onUpload={(f) => docs.onUpload('businessPanDocument', f)}
              onRemove={() => docs.onRemove('businessPanDocument')}
            />
          )}
        </div>
      </div>
    </StepShell>
  );
}
