import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AlertCircle, RefreshCw, Clock } from 'lucide-react';
import { AppDispatch, RootState } from '../store';
import {
  fetchOnboarding,
  saveSections,
  uploadDocument,
  deleteDocument,
  submitOnboarding,
  clearOnboardingError,
} from '../store/slices/onboardingSlice';
import { useLocationActions } from '../hooks/useLocationActions';
import type { StepKey, ProfileSectionsUpdate, DocumentType } from '../types/onboarding';
import { STEP_ORDER, STEP_TITLES } from '../data/onboardingConstants';
import { StepNav } from '../components/onboarding/StepNav';
import { ProgressBar, OnboardingStatusBadge } from '../components/onboarding/OnboardingProgressBar';
import type { StepProps, DocActions, LocationActions } from '../components/onboarding/StepShell';
import { ContactStep } from '../components/onboarding/steps/ContactStep';
import { BusinessStep } from '../components/onboarding/steps/BusinessStep';
import { TaxStep } from '../components/onboarding/steps/TaxStep';
import { AddressStep } from '../components/onboarding/steps/AddressStep';
import { PickupLocationsStep } from '../components/onboarding/steps/PickupLocationsStep';
import { BrandsStep } from '../components/onboarding/steps/BrandsStep';
import { BankStep } from '../components/onboarding/steps/BankStep';
import { DocumentsStep } from '../components/onboarding/steps/DocumentsStep';
import { GrievanceStep } from '../components/onboarding/steps/GrievanceStep';
import { AgreementStep } from '../components/onboarding/steps/AgreementStep';
import { ReviewStep } from '../components/onboarding/steps/ReviewStep';
import { Button } from '../components/ui/button';

type AnyStep = StepKey | 'review';

const STEP_COMPONENTS: Record<StepKey, React.ComponentType<StepProps>> = {
  contact: ContactStep,
  business: BusinessStep,
  tax: TaxStep,
  registeredAddress: AddressStep,
  pickupLocations: PickupLocationsStep,
  brands: BrandsStep,
  bank: BankStep,
  documents: DocumentsStep,
  grievanceOfficer: GrievanceStep,
  agreement: AgreementStep,
};

const isStep = (v: string | null): v is AnyStep => !!v && (STEP_ORDER as string[]).includes(v);

export function Onboarding() {
  const dispatch = useDispatch<AppDispatch>();
  const { profile, progress, loading, saving, uploading, error, fieldErrors, loaded } = useSelector(
    (state: RootState) => state.onboarding,
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [current, setCurrent] = React.useState<AnyStep | null>(isStep(searchParams.get('step')) ? (searchParams.get('step') as AnyStep) : null);

  React.useEffect(() => {
    dispatch(fetchOnboarding());
  }, [dispatch]);

  // Land on the first incomplete step (or review) when no ?step= is given
  React.useEffect(() => {
    if (current || !progress) return;
    const firstIncomplete = progress.steps.find((s) => !s.complete)?.key;
    setCurrent(firstIncomplete || 'review');
  }, [progress, current]);

  // keep ?step= in sync so links / refresh preserve position
  React.useEffect(() => {
    if (!current) return;
    if (searchParams.get('step') !== current) {
      const next = new URLSearchParams(searchParams);
      next.set('step', current);
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // surface mutation errors
  React.useEffect(() => {
    if (error && loaded) {
      toast.error(error);
      dispatch(clearOnboardingError());
    }
  }, [error, loaded, dispatch]);

  const goTo = (step: AnyStep) => {
    setCurrent(step);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const idx = current ? STEP_ORDER.indexOf(current) : 0;
  const onBack = idx > 0 ? () => goTo(STEP_ORDER[idx - 1]) : undefined;
  const onNext = () => goTo(STEP_ORDER[Math.min(idx + 1, STEP_ORDER.length - 1)]);

  const onSave = async (sections: ProfileSectionsUpdate) => {
    const res = await dispatch(saveSections(sections));
    if (saveSections.fulfilled.match(res)) {
      toast.success('Saved');
      return true;
    }
    return false;
  };

  const docs: DocActions = {
    documents: profile?.documents || {},
    uploading,
    onUpload: async (type: DocumentType, file: File) => {
      const res = await dispatch(uploadDocument({ type, file }));
      if (uploadDocument.fulfilled.match(res)) toast.success('Document uploaded');
    },
    onRemove: async (type: DocumentType) => {
      const res = await dispatch(deleteDocument(type));
      if (deleteDocument.fulfilled.match(res)) toast.success('Document removed');
    },
  };

  const locations: LocationActions = useLocationActions();

  const onSubmit = async () => {
    const res = await dispatch(submitOnboarding());
    if (submitOnboarding.fulfilled.match(res)) {
      toast.success('Submitted for verification! We will notify you once reviewed.');
      return true;
    }
    return false;
  };

  if (loading && !profile) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-foreground" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[var(--destructive)]/25 bg-[var(--destructive)]/5 p-6 text-center">
        <AlertCircle className="mx-auto mb-2 h-8 w-8 text-[var(--destructive)]" />
        <p className="font-medium text-[var(--destructive)]">Couldn't load your onboarding profile</p>
        <p className="mt-1 text-sm text-[var(--destructive)]">{error || 'Please try again.'}</p>
        <Button className="mt-4" variant="outline" onClick={() => dispatch(fetchOnboarding())}>
          <RefreshCw className="mr-1.5 h-4 w-4" /> Retry
        </Button>
      </div>
    );
  }

  const percent = progress?.percent ?? 0;
  const status = profile.onboarding?.status || 'draft';
  const stepProps: StepProps = {
    profile,
    docs,
    locations,
    fieldErrors,
    saving,
    onSave,
    onBack,
    onNext,
    locked: false,
  };

  const CurrentStep = current && current !== 'review' ? STEP_COMPONENTS[current] : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold text-foreground">Seller Onboarding</h1>
              <OnboardingStatusBadge status={status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Complete your KANSUMER seller profile — business identity, tax details, pickup locations, bank account and documents — to
              get verified and start selling.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground lg:pt-1">
            <Clock className="h-3.5 w-3.5" />
            {profile.updatedAt ? `Last saved ${new Date(profile.updatedAt).toLocaleString()}` : 'Not saved yet'}
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-end justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">
                {percent >= 100 ? 'All sections complete' : `Onboarding ${percent}% complete`}
              </p>
              <p className="text-xs text-muted-foreground">
                {progress?.completedCount ?? 0} of {progress?.totalSteps ?? 9} sections done
                {current && current !== 'review' ? ` · Current: ${STEP_TITLES[current].title}` : ''}
              </p>
            </div>
            <span className="text-2xl font-bold tabular-nums text-foreground">{percent}%</span>
          </div>
          <ProgressBar percent={percent} size="lg" />
          {/* segmented step markers */}
          <div className="mt-2 hidden gap-1 md:grid" style={{ gridTemplateColumns: `repeat(${progress?.steps.length || 9}, minmax(0, 1fr))` }}>
            {progress?.steps.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => goTo(s.key)}
                title={`${s.label}${s.complete ? ' — complete' : ` — ${s.missing.length} pending`}`}
                className={`h-1.5 rounded-full transition-colors ${
                  s.complete ? 'bg-[var(--success)]' : current === s.key ? 'bg-[var(--info)]' : 'bg-secondary hover:bg-border'
                }`}
                aria-label={s.label}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border border-border bg-white p-3 shadow-sm">
            <StepNav current={current || 'contact'} progress={progress} onSelect={goTo} />
          </div>
        </aside>

        <main className="min-w-0">
          {current === 'review' ? (
            <ReviewStep profile={profile} progress={progress} saving={saving} onBack={() => goTo(STEP_ORDER[STEP_ORDER.length - 2])} onJump={goTo} onSubmit={onSubmit} />
          ) : CurrentStep ? (
            <CurrentStep key={current} {...stepProps} />
          ) : null}
        </main>
      </div>
    </div>
  );
}
