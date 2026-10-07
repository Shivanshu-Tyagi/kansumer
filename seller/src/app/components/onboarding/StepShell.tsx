import React from 'react';
import { ArrowLeft, ArrowRight, Loader2, Save } from 'lucide-react';
import type {
  SellerProfile,
  ProfileSectionsUpdate,
  StepKey,
  Documents,
  DocumentType,
  PickupLocationInput,
} from '../../types/onboarding';
import { STEP_TITLES } from '../../data/onboardingConstants';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader } from '../ui/card';

export interface DocActions {
  documents: Documents;
  uploading: DocumentType | null;
  onUpload: (type: DocumentType, file: File) => void;
  onRemove: (type: DocumentType) => void;
}

export interface LocationActions {
  onAdd: (data: PickupLocationInput) => Promise<boolean>;
  onUpdate: (locationId: string, data: Partial<PickupLocationInput>) => Promise<boolean>;
  onDelete: (locationId: string) => Promise<boolean>;
}

export interface StepProps {
  profile: SellerProfile;
  docs: DocActions;
  locations: LocationActions;
  /** Server-side validation errors keyed by "section.field" */
  fieldErrors: Record<string, string>;
  saving: boolean;
  /** Persist one or more sections. Resolves true on success. */
  onSave: (sections: ProfileSectionsUpdate) => Promise<boolean>;
  onBack?: () => void;
  onNext: () => void;
  /** Read-only once the profile is approved (sellers can still view) */
  locked?: boolean;
}

interface ShellProps {
  step: StepKey | 'review';
  children: React.ReactNode;
  onBack?: () => void;
  /** Primary action; omit to hide the footer */
  onPrimary?: () => void;
  primaryLabel?: string;
  primaryIcon?: React.ReactNode;
  saving?: boolean;
  primaryDisabled?: boolean;
  secondary?: React.ReactNode;
  missing?: string[];
  headerExtra?: React.ReactNode;
}

export function StepShell({
  step,
  children,
  onBack,
  onPrimary,
  primaryLabel = 'Save & Continue',
  primaryIcon,
  saving,
  primaryDisabled,
  secondary,
  missing,
  headerExtra,
}: ShellProps) {
  const meta = STEP_TITLES[step];
  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{meta.title}</h2>
            <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
          </div>
          {headerExtra}
        </div>
        {missing && missing.length > 0 && (
          <div className="mt-3 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning)]/5 px-3 py-2 text-xs text-[var(--warning)]">
            <span className="font-semibold">Still needed: </span>
            {missing.join(' · ')}
          </div>
        )}
      </CardHeader>
      <CardContent className="pt-6">
        {children}
        {(onPrimary || onBack) && (
          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {onBack && (
                <Button type="button" variant="ghost" onClick={onBack} disabled={saving}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {secondary}
              {onPrimary && (
                <Button type="button" onClick={onPrimary} disabled={saving || primaryDisabled} className="min-w-[160px]">
                  {saving ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    primaryIcon ?? <Save className="mr-1.5 h-4 w-4" />
                  )}
                  {saving ? 'Saving…' : primaryLabel}
                  {!saving && !primaryIcon && <ArrowRight className="ml-1.5 h-4 w-4" />}
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Two-column responsive grid for form fields */
export function FieldGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 1 | 2 | 3 }) {
  const cls = cols === 3 ? 'md:grid-cols-3' : cols === 2 ? 'md:grid-cols-2' : '';
  return <div className={`grid grid-cols-1 gap-4 ${cls}`}>{children}</div>;
}
