import React from 'react';
import { Pencil, CheckCircle2, AlertTriangle, Send, Loader2, Hourglass, XCircle, FileText, ExternalLink } from 'lucide-react';
import { StepShell } from '../StepShell';
import { OnboardingStatusBadge, ProgressBar } from '../OnboardingProgressBar';
import type { SellerProfile, OnboardingProgress, StepKey, DocumentType } from '../../../types/onboarding';
import { BUSINESS_TYPE_LABEL, DOCUMENT_META, PICKUP_TYPES, STEP_TITLES } from '../../../data/onboardingConstants';
import { fileUrl, isPdf, maskAccount, formatAddress } from '../../../utils/onboardingUtils';
import { Button } from '../../ui/button';
import { cn } from '../../ui/utils';

interface Props {
  profile: SellerProfile;
  progress: OnboardingProgress | null;
  saving: boolean;
  onBack: () => void;
  onJump: (step: StepKey) => void;
  onSubmit: () => Promise<boolean>;
}

const Row = ({ label, value, mono }: { label: string; value?: React.ReactNode; mono?: boolean }) => (
  <div className="grid grid-cols-3 gap-2 py-1.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className={cn('col-span-2 text-foreground', mono && 'font-mono text-[13px]', !value && 'text-muted-foreground')}>{value || '—'}</dd>
  </div>
);

const Section = ({
  stepKey,
  progress,
  onJump,
  children,
}: {
  stepKey: StepKey;
  progress: OnboardingProgress | null;
  onJump: (s: StepKey) => void;
  children: React.ReactNode;
}) => {
  const step = progress?.steps.find((s) => s.key === stepKey);
  const complete = !!step?.complete;
  return (
    <section className={cn('rounded-xl border bg-white', complete ? 'border-border' : 'border-[var(--warning)]/25')}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          {complete ? <CheckCircle2 className="h-4 w-4 text-[var(--success)]" /> : <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />}
          <h3 className="text-sm font-semibold text-foreground">{STEP_TITLES[stepKey].title}</h3>
        </div>
        <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => onJump(stepKey)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
        </Button>
      </header>
      {!complete && step && step.missing.length > 0 && (
        <div className="border-b border-[var(--warning)]/20 bg-[var(--warning)]/5 px-4 py-2 text-xs text-[var(--warning)]">
          Missing: {step.missing.join(' · ')}
        </div>
      )}
      <dl className="divide-y divide-gray-50 px-4 py-2">{children}</dl>
    </section>
  );
};

export function ReviewStep({ profile, progress, saving, onBack, onJump, onSubmit }: Props) {
  const p = profile;
  const status = p.onboarding?.status || 'draft';
  const percent = progress?.percent ?? 0;
  const canSubmit = !!progress?.isComplete && (status === 'draft' || status === 'rejected');
  const docs = p.documents || {};

  const docLink = (type: DocumentType) => {
    const url = docs[type];
    if (!url) return undefined;
    return (
      <a href={fileUrl(url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--info)] hover:underline">
        {isPdf(url) ? <FileText className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />} View
      </a>
    );
  };

  const banner = (() => {
    if (status === 'approved')
      return (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--success)]/25 bg-[var(--success)]/5 p-4 text-sm text-[var(--success)]">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Your seller account is verified.</p>
            <p>You're all set to list products. Changes to bank or tax details may require re-verification.</p>
          </div>
        </div>
      );
    if (status === 'submitted' || status === 'under_review')
      return (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--info)]/25 bg-[var(--info)]/5 p-4 text-sm text-[var(--info)]">
          <Hourglass className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Submitted for verification{p.onboarding.submittedAt ? ` on ${new Date(p.onboarding.submittedAt).toLocaleDateString()}` : ''}.</p>
            <p>Our team typically reviews documents within 2–3 working days. You can still edit details; edits that remove required information will move the application back to draft.</p>
          </div>
        </div>
      );
    if (status === 'rejected')
      return (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--destructive)]/25 bg-[var(--destructive)]/5 p-4 text-sm text-[var(--destructive)]">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Your application needs changes.</p>
            <p>{p.onboarding.rejectionReason || 'Please review the details below, fix any issues and submit again.'}</p>
          </div>
        </div>
      );
    if (!progress?.isComplete)
      return (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning)]/5 p-4 text-sm text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{100 - percent}% still to go.</p>
            <p>Complete the sections marked below to enable submission.</p>
          </div>
        </div>
      );
    return (
      <div className="flex items-start gap-3 rounded-xl border border-[var(--success)]/25 bg-[var(--success)]/5 p-4 text-sm text-[var(--success)]">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">Everything looks complete.</p>
          <p>Review the summary and submit your profile for verification.</p>
        </div>
      </div>
    );
  })();

  const b = p.business || {};
  const t = p.tax || {};
  const bank = p.bank || {};
  const g = p.grievanceOfficer || {};
  const a = p.agreement || {};
  const sla = a.sla || {};

  return (
    <StepShell
      step="review"
      onBack={onBack}
      onPrimary={canSubmit ? () => void onSubmit() : undefined}
      primaryLabel={status === 'rejected' ? 'Resubmit for verification' : 'Submit for verification'}
      primaryIcon={saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
      saving={saving}
      headerExtra={<OnboardingStatusBadge status={status} />}
    >
      <div className="space-y-5">
        {banner}

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {progress?.completedCount ?? 0} of {progress?.totalSteps ?? 9} sections complete
            </span>
            <span className="font-semibold text-foreground">{percent}%</span>
          </div>
          <ProgressBar percent={percent} />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Section stepKey="contact" progress={progress} onJump={onJump}>
            <Row label="Name" value={p.contact?.name} />
            <Row label="Mobile" value={p.contact?.mobile} />
            <Row label="Alt. mobile" value={p.contact?.alternateMobile} />
            <Row label="Email" value={p.contact?.email} />
          </Section>

          <Section stepKey="business" progress={progress} onJump={onJump}>
            <Row label="Type" value={b.type ? BUSINESS_TYPE_LABEL[b.type as keyof typeof BUSINESS_TYPE_LABEL] : undefined} />
            <Row label="Legal name" value={b.legalName} />
            <Row label="Display name" value={b.displayName} />
            {(b.type === 'llp' || b.type === 'private_limited' || b.type === 'public_limited') && (
              <Row label={b.type === 'llp' ? 'LLPIN' : 'CIN'} value={b.cin} mono />
            )}
            {b.authorizedSignatory?.name && <Row label="Auth. signatory" value={`${b.authorizedSignatory.name}${b.authorizedSignatory.mobile ? ` · ${b.authorizedSignatory.mobile}` : ''}`} />}
            {b.members && b.members.length > 0 && (
              <Row label="Members" value={b.members.map((m) => m.name).filter(Boolean).join(', ')} />
            )}
          </Section>

          <Section stepKey="tax" progress={progress} onJump={onJump}>
            {t.gstExempt ? (
              <Row label="GST" value={`Exempt — ${t.gstExemptReason || ''}`} />
            ) : (
              <>
                <Row label="GSTIN" value={t.gstin} mono />
                <Row label="GST name" value={t.gstRegisteredName} />
                <Row label="GST address" value={t.gstRegisteredAddress} />
              </>
            )}
            <Row label="PAN" value={t.pan} mono />
            <Row label="Name on PAN" value={t.panName} />
            <Row label="Business PAN" value={t.businessPan} mono />
          </Section>

          <Section stepKey="registeredAddress" progress={progress} onJump={onJump}>
            <Row label="Address" value={formatAddress(p.registeredAddress)} />
            <Row label="Country" value={p.registeredAddress?.country || 'India'} />
          </Section>

          <Section stepKey="pickupLocations" progress={progress} onJump={onJump}>
            {(p.pickupLocations || []).length === 0 && <Row label="Locations" value={undefined} />}
            {(p.pickupLocations || []).map((l) => (
              <Row
                key={l.locationId}
                label={l.name}
                value={
                  <span>
                    {[l.addressLine1, l.city, l.state, l.pincode].filter(Boolean).join(', ')}
                    <span className="ml-2 text-[11px] text-muted-foreground">
                      {PICKUP_TYPES.find((x) => x.value === l.type)?.label || 'Warehouse'} · {l.locationId}
                      {l.isDefault ? ' · default' : ''}
                    </span>
                  </span>
                }
              />
            ))}
          </Section>

          <Section stepKey="bank" progress={progress} onJump={onJump}>
            <Row label="Holder" value={bank.accountHolderName} />
            <Row label="Account" value={maskAccount(bank.accountNumber)} mono />
            <Row label="IFSC" value={bank.ifsc} mono />
            <Row label="Bank" value={[bank.bankName, bank.branch].filter(Boolean).join(', ')} />
            <Row label="Type" value={bank.accountType ? bank.accountType[0].toUpperCase() + bank.accountType.slice(1) : undefined} />
            <Row label="Cancelled cheque" value={docLink('cancelledCheque')} />
          </Section>

          <Section stepKey="documents" progress={progress} onJump={onJump}>
            {(Object.keys(DOCUMENT_META) as DocumentType[])
              .filter((k) => k !== 'cancelledCheque')
              .map((k) => (
                <Row key={k} label={DOCUMENT_META[k].label} value={docLink(k)} />
              ))}
          </Section>

          <Section stepKey="grievanceOfficer" progress={progress} onJump={onJump}>
            <Row label="Name" value={g.name} />
            <Row label="Designation" value={g.designation} />
            <Row label="Email" value={g.email} />
            <Row label="Mobile" value={g.mobile} />
          </Section>

          <Section stepKey="agreement" progress={progress} onJump={onJump}>
            <Row label="Dispatch SLA" value={sla.dispatchTimeDays !== undefined ? `${sla.dispatchTimeDays} day(s)` : undefined} />
            <Row label="Return window" value={sla.returnWindowDays !== undefined ? `${sla.returnWindowDays} day(s)` : undefined} />
            <Row label="Working days" value={sla.workingDays?.join(', ')} />
            <Row
              label="Agreement"
              value={
                a.acceptedTerms && a.acceptedSellerAgreement
                  ? `Accepted${a.acceptedAt ? ` on ${new Date(a.acceptedAt).toLocaleDateString()}` : ''} (v${a.acceptedVersion || '1.0'})`
                  : 'Not accepted'
              }
            />
          </Section>
        </div>
      </div>
    </StepShell>
  );
}
