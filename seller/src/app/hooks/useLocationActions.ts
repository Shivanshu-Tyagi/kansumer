import { useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { AppDispatch } from '../store';
import { addPickupLocation, updatePickupLocation, deletePickupLocation } from '../store/slices/onboardingSlice';
import type { LocationActions } from '../components/onboarding/StepShell';
import type { PickupLocationInput } from '../types/onboarding';

/**
 * The add/update/delete pickup-location dispatch wiring, shared between the
 * onboarding wizard (pages/Onboarding.tsx) and the standalone post-onboarding
 * Locations page (pages/Locations.tsx) — same SellerProfile.pickupLocations
 * data, same endpoints, two entry points into the same UI (PickupLocationsManager).
 */
export function useLocationActions(): LocationActions {
  const dispatch = useDispatch<AppDispatch>();

  return {
    onAdd: async (data: PickupLocationInput) => {
      const res = await dispatch(addPickupLocation(data));
      if (addPickupLocation.fulfilled.match(res)) {
        toast.success('Pickup location added');
        return true;
      }
      return false;
    },
    onUpdate: async (locationId, data) => {
      const res = await dispatch(updatePickupLocation({ locationId, data }));
      if (updatePickupLocation.fulfilled.match(res)) {
        toast.success('Pickup location updated');
        return true;
      }
      return false;
    },
    onDelete: async (locationId) => {
      const res = await dispatch(deletePickupLocation(locationId));
      if (deletePickupLocation.fulfilled.match(res)) {
        toast.success('Pickup location removed');
        return true;
      }
      return false;
    },
  };
}
