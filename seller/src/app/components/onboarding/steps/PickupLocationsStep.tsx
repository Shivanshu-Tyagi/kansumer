import type { StepProps } from '../StepShell';
import { StepShell } from '../StepShell';
import { PickupLocationsManager } from './PickupLocationsManager';

export function PickupLocationsStep({ profile, locations, fieldErrors, saving, onBack, onNext, locked }: StepProps) {
  const list = (profile.pickupLocations || []).filter((l) => l.isActive !== false);
  return (
    <StepShell step="pickupLocations" onBack={onBack} onPrimary={list.length > 0 ? onNext : undefined} primaryLabel="Continue" saving={saving}>
      <PickupLocationsManager profile={profile} locations={locations} fieldErrors={fieldErrors} saving={saving} locked={locked} />
    </StepShell>
  );
}
