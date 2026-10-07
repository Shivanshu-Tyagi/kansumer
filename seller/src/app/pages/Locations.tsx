import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Loader2, MapPin } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { useLocationActions } from '../hooks/useLocationActions';
import { PickupLocationsManager } from '../components/onboarding/steps/PickupLocationsManager';
import { Card, CardContent } from '../components/ui/card';

/**
 * Standalone fulfillment-location management, independent of onboarding —
 * previously a seller could only add/edit pickup locations by re-entering
 * the onboarding wizard. Same data (SellerProfile.pickupLocations), same
 * endpoints, same UI as the onboarding step (see PickupLocationsManager).
 */
export function Locations() {
  const dispatch = useDispatch<AppDispatch>();
  const { profile, loading, saving, fieldErrors, loaded } = useSelector((state: RootState) => state.onboarding);
  const locations = useLocationActions();

  React.useEffect(() => {
    if (!loaded) dispatch(fetchOnboarding());
  }, [dispatch, loaded]);

  if (loading && !profile) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--info)]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <MapPin className="h-8 w-8 text-muted-foreground/60 mb-3" />
        <p className="text-muted-foreground font-medium">Complete onboarding to set up your first pickup location.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Fulfillment Locations</h1>
        <p className="text-muted-foreground">
          The warehouses, stores and offices your orders ship from. Add as many as you need — the default
          location is used whenever an order doesn't specify one.
        </p>
      </div>

      <Card className="border-border shadow-sm">
        <CardContent className="pt-6">
          <PickupLocationsManager profile={profile} locations={locations} fieldErrors={fieldErrors} saving={saving} />
        </CardContent>
      </Card>
    </div>
  );
}
