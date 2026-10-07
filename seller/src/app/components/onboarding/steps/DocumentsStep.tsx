import React from 'react';
import type { StepProps } from '../StepShell';
import { StepShell } from '../StepShell';
import { SectionTitle } from '../FormField';
import { DocumentUpload } from '../DocumentUpload';
import type { DocumentType } from '../../../types/onboarding';

const MULTI = ['partnership', 'llp', 'private_limited', 'public_limited'];

export function DocumentsStep({ profile, docs, onBack, onNext, saving, locked }: StepProps) {
  const gstExempt = !!profile.tax?.gstExempt;
  const bizType = profile.business?.type || '';
  const isMulti = MULTI.includes(bizType);

  const requiredDocs: { type: DocumentType; required: boolean; imagesOnly?: boolean; show: boolean }[] = [
    { type: 'panDocument', required: true, show: true },
    { type: 'gstCertificate', required: !gstExempt, show: !gstExempt },
    { type: 'businessPanDocument', required: false, show: isMulti || !!profile.tax?.businessPan },
    { type: 'cancelledCheque', required: true, show: true },
    { type: 'signature', required: true, imagesOnly: true, show: true },
  ];
  const optionalDocs: { type: DocumentType; show: boolean }[] = [
    { type: 'addressProof', show: true },
    { type: 'incorporationCertificate', show: isMulti },
  ];

  const card = (d: { type: DocumentType; required?: boolean; imagesOnly?: boolean }) => (
    <DocumentUpload
      key={d.type}
      type={d.type}
      url={docs.documents[d.type]}
      required={d.required}
      imagesOnly={d.imagesOnly}
      uploading={docs.uploading === d.type}
      disabled={locked}
      onUpload={(f) => docs.onUpload(d.type, f)}
      onRemove={() => docs.onRemove(d.type)}
    />
  );

  const allRequiredDone = requiredDocs.filter((d) => d.show && d.required).every((d) => !!docs.documents[d.type]);

  return (
    <StepShell
      step="documents"
      onBack={onBack}
      onPrimary={onNext}
      primaryLabel="Continue"
      primaryDisabled={!allRequiredDone && !locked}
      saving={saving}
    >
      <div className="space-y-6">
        <SectionTitle description="Uploads are saved instantly. Clear, uncropped scans or photos verify fastest.">
          Required documents
        </SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {requiredDocs.filter((d) => d.show).map(card)}
        </div>

        <SectionTitle description="Optional — speeds up verification for new businesses.">Supporting documents</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {optionalDocs.filter((d) => d.show).map((d) => card({ type: d.type }))}
        </div>

        <div className="rounded-lg bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">Signature</p>
          <p className="mt-0.5">
            Sign on plain white paper with a dark pen and upload a clear photo / scan (JPG or PNG). It is attached to the seller agreement and
            used on invoices where required.
          </p>
        </div>
      </div>
    </StepShell>
  );
}
