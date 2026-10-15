import type { StepProps } from '../StepShell';
import { StepShell } from '../StepShell';
import { BrandsManager } from '../../BrandsManager';

/**
 * Optional step. Brands are verified on their own, outside the KYC review, so this step never blocks
 * submitting onboarding: a seller can add their brands now or later from the Brands page.
 */
export function BrandsStep({ saving, onBack, onNext }: StepProps) {
  return (
    <StepShell step="brands" onBack={onBack} onPrimary={onNext} primaryLabel="Continue" saving={saving}>
      <div className="mb-5 rounded-lg border bg-secondary/40 p-3.5 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Optional.</span> Does your company sell under more than one brand? Add each one here. Admin verifies every brand on its own, and you can add or change them any time from <span className="font-medium text-foreground">Brands</span> in the sidebar.
      </div>
      <BrandsManager from="onboarding" />
    </StepShell>
  );
}
