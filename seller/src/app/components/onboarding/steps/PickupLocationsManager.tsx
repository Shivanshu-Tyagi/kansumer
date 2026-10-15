import React from 'react';
import { Plus, MapPin, Pencil, Trash2, Star, Warehouse, Store, Building, Boxes, Loader2, Phone, User } from 'lucide-react';
import type { LocationActions } from '../StepShell';
import { FieldGrid } from '../StepShell';
import { TextField, SelectField } from '../FormField';
import { usePincodeLookup } from '../../../hooks/usePincodeLookup';
import { INDIAN_STATES, PICKUP_TYPES } from '../../../data/onboardingConstants';
import type { SellerProfile, PickupLocation, PickupLocationInput, PickupType } from '../../../types/onboarding';
import { PATTERNS, checkFormat, required, compact, type FieldErrors } from '../../../utils/onboardingUtils';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../ui/alert-dialog';
import { cn } from '../../ui/utils';

const TYPE_ICON: Record<PickupType, React.ComponentType<{ className?: string }>> = {
  warehouse: Warehouse,
  store: Store,
  office: Building,
  fulfillment_center: Boxes,
};

type LocForm = {
  name: string;
  contactPerson: string;
  mobile: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  type: PickupType;
  isDefault: boolean;
};

const emptyForm = (): LocForm => ({
  name: '',
  contactPerson: '',
  mobile: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  pincode: '',
  gstin: '',
  type: 'warehouse',
  isDefault: false,
});

const fromLocation = (l: PickupLocation): LocForm => ({
  name: l.name || '',
  contactPerson: l.contactPerson || '',
  mobile: l.mobile || '',
  addressLine1: l.addressLine1 || '',
  addressLine2: l.addressLine2 || '',
  city: l.city || '',
  state: l.state || '',
  pincode: l.pincode || '',
  gstin: l.gstin || '',
  type: (l.type as PickupType) || 'warehouse',
  isDefault: !!l.isDefault,
});

interface PickupLocationsManagerProps {
  profile: SellerProfile;
  locations: LocationActions;
  fieldErrors: Record<string, string>;
  saving: boolean;
  locked?: boolean;
  /** Rendered above the "Add Location" button — page title/description own the header elsewhere. */
  headerExtra?: React.ReactNode;
}

/**
 * The pickup-location list + add/edit/delete UI, shared between the
 * onboarding wizard (PickupLocationsStep, wrapped in StepShell) and the
 * standalone post-onboarding Locations page (pages/Locations.tsx) — the
 * onboarding step is the only place this used to live, which meant editing
 * a location required re-entering the onboarding flow (see architecture
 * audit). Same component, same backend endpoints, two entry points.
 */
const OTHER_GST = '__other';
const NO_GST = '__none';

export function PickupLocationsManager({ profile, locations, fieldErrors, saving, locked, headerExtra }: PickupLocationsManagerProps) {
  const list = (profile.pickupLocations || []).filter((l) => l.isActive !== false);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PickupLocation | null>(null);
  const [form, setForm] = React.useState<LocForm>(emptyForm());
  // Fill city and state from the pincode; the state must be one of the listed names
  const pinTyped = React.useRef(false);
  const pin = usePincodeLookup(form.pincode, (info) => {
    if (!pinTyped.current) return; // a saved address keeps its own wording
    const state = INDIAN_STATES.find((s) => s.toLowerCase() === info.state.toLowerCase());
    setForm((f) => ({ ...f, city: info.city, state: state || f.state }));
  });

  // GSTINs the seller already gave us: the one from onboarding, plus any used on other locations
  const knownGstins = Array.from(new Set([profile.tax?.gstin, ...list.map((l) => l.gstin)].filter(Boolean) as string[]));
  const [otherGstin, setOtherGstin] = React.useState(false);
  const gstChoice = otherGstin || (form.gstin && !knownGstins.includes(form.gstin)) ? OTHER_GST : form.gstin || NO_GST;

  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [deleting, setDeleting] = React.useState<PickupLocation | null>(null);
  const [busy, setBusy] = React.useState(false);

  const startAdd = () => {
    setEditing(null);
    setOtherGstin(false);
    setForm({ ...emptyForm(), isDefault: list.length === 0, contactPerson: profile.contact?.name || '', mobile: profile.contact?.mobile || '', gstin: profile.tax?.gstin || '' });
    setErrors({});
    setOpen(true);
  };
  const startEdit = (l: PickupLocation) => {
    setEditing(l);
    setOtherGstin(false);
    setForm(fromLocation(l));
    setErrors({});
    setOpen(true);
  };

  const set = (k: keyof LocForm) => (v: any) => setForm((f) => ({ ...f, [k]: v }));
  const err = (k: string) => errors[k] || fieldErrors[k];

  const copyRegistered = () => {
    const a = profile.registeredAddress || {};
    setForm((f) => ({
      ...f,
      addressLine1: a.line1 || '',
      addressLine2: [a.line2, a.landmark].filter(Boolean).join(', '),
      city: a.city || '',
      state: a.state || '',
      pincode: a.pincode || '',
      gstin: profile.tax?.gstin || f.gstin,
    }));
  };

  const validate = () => {
    const e: FieldErrors = {};
    e.name = required(form.name);
    e.contactPerson = required(form.contactPerson);
    e.mobile = checkFormat(form.mobile, PATTERNS.mobile, 'Enter a valid 10-digit mobile', true);
    e.addressLine1 = required(form.addressLine1);
    e.city = required(form.city);
    e.state = required(form.state);
    e.pincode = checkFormat(form.pincode, PATTERNS.pincode, 'Enter a valid 6-digit pincode', true) || (pin.status === 'invalid' ? pin.message : pin.status === 'checking' ? 'Checking pincode…' : '');
    e.gstin = checkFormat(form.gstin, PATTERNS.gstin, 'Enter a valid 15-character GSTIN');
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setBusy(true);
    const payload = compact(form) as PickupLocationInput;
    const ok = editing ? await locations.onUpdate(editing.locationId, payload) : await locations.onAdd(payload);
    setBusy(false);
    if (ok) setOpen(false);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    await locations.onDelete(deleting.locationId);
    setBusy(false);
    setDeleting(null);
  };

  const makeDefault = (l: PickupLocation) => locations.onUpdate(l.locationId, { isDefault: true });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Add every warehouse or store orders will be dispatched from. Each location gets its own internal{' '}
          <span className="font-mono text-xs">locationId</span>; the default location is used when a product has none assigned.
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {headerExtra}
          {!locked && (
            <Button type="button" onClick={startAdd} size="sm">
              <Plus className="mr-1.5 h-4 w-4" /> Add Location
            </Button>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-border p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--info)]/5 text-[var(--info)]">
            <MapPin className="h-6 w-6" />
          </div>
          <p className="font-medium text-foreground">No pickup locations yet</p>
          <p className="mt-1 text-sm text-muted-foreground">At least one pickup location is required to start selling.</p>
          {!locked && (
            <Button type="button" className="mt-4" onClick={startAdd}>
              <Plus className="mr-1.5 h-4 w-4" /> Add your first location
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.map((l) => {
            const Icon = TYPE_ICON[(l.type as PickupType) || 'warehouse'] || Warehouse;
            const typeLabel = PICKUP_TYPES.find((t) => t.value === l.type)?.label || 'Warehouse';
            const incomplete = !l.contactPerson || !l.mobile || !l.addressLine1 || !l.city || !l.state || !l.pincode;
            return (
              <div
                key={l.locationId}
                className={cn(
                  'relative rounded-xl border bg-white p-4 shadow-sm',
                  l.isDefault ? 'border-[var(--info)]/30 ring-1 ring-[var(--info)]/20' : 'border-border',
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground/80">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate font-semibold text-foreground">{l.name}</h4>
                      {l.isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--info)]/5 px-2 py-0.5 text-[11px] font-medium text-[var(--info)]">
                          <Star className="h-3 w-3 fill-blue-600 text-[var(--info)]" /> Default
                        </span>
                      )}
                      {incomplete && (
                        <span className="rounded-full bg-[var(--warning)]/5 px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">Incomplete</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {typeLabel} · <span className="font-mono">{l.locationId}</span>
                    </p>
                    <p className="mt-2 text-sm text-foreground/80">
                      {[l.addressLine1, l.addressLine2, l.city, l.state, l.pincode].filter(Boolean).join(', ') || '—'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {l.contactPerson && (
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3" /> {l.contactPerson}
                        </span>
                      )}
                      {l.mobile && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {l.mobile}
                        </span>
                      )}
                      {l.gstin && <span className="font-mono">GSTIN {l.gstin}</span>}
                    </div>
                  </div>
                </div>
                {!locked && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                    <Button type="button" size="sm" variant="outline" onClick={() => startEdit(l)}>
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                    </Button>
                    {!l.isDefault && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => makeDefault(l)} disabled={saving}>
                        <Star className="mr-1.5 h-3.5 w-3.5" /> Make default
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="ml-auto text-[var(--destructive)] hover:bg-[var(--destructive)]/5 hover:text-[var(--destructive)]"
                      onClick={() => setDeleting(l)}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / edit dialog */}
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit pickup location' : 'Add pickup location'}</DialogTitle>
            <DialogDescription>
              {editing ? (
                <>
                  Location ID <span className="font-mono">{editing.locationId}</span>
                </>
              ) : (
                'Orders will be picked up from this address.'
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <FieldGrid>
              <TextField id="loc-name" label="Location Name" required value={form.name} onChange={set('name')} placeholder="e.g. Jaipur Warehouse" error={err('name')} />
              <SelectField
                id="loc-type"
                label="Warehouse / Pickup Type"
                value={form.type}
                onChange={(v) => set('type')(v as PickupType)}
                options={PICKUP_TYPES}
                error={err('type')}
              />
              <TextField id="loc-contact" label="Contact Person" required value={form.contactPerson} onChange={set('contactPerson')} error={err('contactPerson')} />
              <TextField
                id="loc-mobile"
                label="Mobile"
                required
                value={form.mobile}
                onChange={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 10))}
                inputMode="numeric"
                maxLength={10}
                error={err('mobile')}
              />
            </FieldGrid>

            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-foreground">Address</p>
              {profile.registeredAddress?.line1 && (
                <button type="button" onClick={copyRegistered} className="text-xs font-medium text-[var(--info)] hover:underline">
                  Same as registered address
                </button>
              )}
            </div>
            <TextField id="loc-line1" label="Address Line 1" required value={form.addressLine1} onChange={set('addressLine1')} error={err('addressLine1')} />
            <TextField id="loc-line2" label="Address Line 2" value={form.addressLine2} onChange={set('addressLine2')} error={err('addressLine2')} />
            <FieldGrid cols={3}>
              <TextField
                id="loc-pincode"
                label="Pincode"
                required
                value={form.pincode}
                onChange={(v) => { pinTyped.current = true; set('pincode')(v.replace(/\D/g, '').slice(0, 6)); }}
                inputMode="numeric"
                maxLength={6}
                hint={pin.status === 'checking' ? 'Checking pincode…' : pin.status === 'valid' ? 'City and state filled in from the pincode' : undefined}
                error={err('pincode') || (pin.status === 'invalid' ? pin.message : undefined)}
              />
              <TextField id="loc-city" label="City" required value={form.city} onChange={set('city')} error={err('city')} />
              <SelectField
                id="loc-state"
                label="State / UT"
                required
                value={form.state}
                onChange={set('state')}
                options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
                placeholder="Select state"
                error={err('state')}
              />
            </FieldGrid>
            <SelectField
              id="loc-gstin-select"
              label="GSTIN for this location"
              value={gstChoice}
              onChange={(v) => {
                setOtherGstin(v === OTHER_GST);
                set('gstin')(v === OTHER_GST || v === NO_GST ? '' : v);
              }}
              options={[
                ...knownGstins.map((g) => ({ value: g, label: g === profile.tax?.gstin ? `${g} (your registration)` : g })),
                { value: OTHER_GST, label: 'A different GSTIN…' },
                { value: NO_GST, label: 'None' },
              ]}
              hint="Required if this location is in a different state than your principal GST registration"
              error={gstChoice === OTHER_GST ? undefined : err('gstin')}
            />
            {gstChoice === OTHER_GST && (
              <TextField
                id="loc-gstin"
                label="GSTIN"
                uppercase
                value={form.gstin}
                onChange={(v) => set('gstin')(v.replace(/[^A-Z0-9]/gi, '').slice(0, 15))}
                maxLength={15}
                error={err('gstin')}
              />
            )}
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={form.isDefault} onCheckedChange={(c) => set('isDefault')(!!c)} disabled={!!editing?.isDefault} />
              Set as default pickup location
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" onClick={save} disabled={busy}>
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {editing ? 'Save changes' : 'Add location'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && !busy && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This pickup location will be removed from your profile. Products mapped to it will fall back to the default location.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={busy} className="bg-[var(--destructive)] hover:bg-[var(--destructive)]">
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
