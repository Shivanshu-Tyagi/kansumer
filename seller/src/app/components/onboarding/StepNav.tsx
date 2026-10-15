import React from 'react';
import { Check, AlertCircle, Circle } from 'lucide-react';
import type { OnboardingProgress, StepKey } from '../../types/onboarding';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { OPTIONAL_STEPS, STEP_ORDER, STEP_TITLES } from '../../data/onboardingConstants';
import { cn } from '../ui/utils';

type AnyStep = StepKey | 'review';

interface Props {
  current: AnyStep;
  progress: OnboardingProgress | null;
  onSelect: (step: AnyStep) => void;
}

/** Vertical stepper with completion state per step. */
export function StepNav({ current, progress, onSelect }: Props) {
  const byKey = new Map(progress?.steps.map((s) => [s.key, s]) || []);
  const brandCount = useSelector((state: RootState) => state.sellerBrand.brands.length);
  const allDone = !!progress?.isComplete;

  return (
    <nav aria-label="Onboarding steps" className="space-y-1">
      {STEP_ORDER.map((key, idx) => {
        const isReview = key === 'review';
        const step = isReview ? null : byKey.get(key as StepKey);
        const optional = OPTIONAL_STEPS.includes(key);
        // Optional steps are not in the KYC progress: they read as done once the seller has added something
        const complete = isReview ? allDone : optional ? key === 'brands' && brandCount > 0 : !!step?.complete;
        const touched = !isReview && !optional && step && !step.complete && step.missing.length < 99; // always show "pending" dot
        const active = current === key;
        const meta = STEP_TITLES[key];

        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            className={cn(
              'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
              active ? 'bg-[var(--info)]/5 ring-1 ring-[var(--info)]/25' : 'hover:bg-secondary/50',
            )}
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={cn(
                'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
                complete
                  ? 'border-[var(--success)] bg-[var(--success)] text-white'
                  : active
                    ? 'border-[var(--info)] bg-[var(--info)] text-white'
                    : 'border-border bg-white text-muted-foreground',
              )}
            >
              {complete ? <Check className="h-3.5 w-3.5" /> : idx + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  'block text-sm font-medium leading-tight',
                  active ? 'text-[var(--info)]' : complete ? 'text-foreground' : 'text-foreground/80',
                )}
              >
                {meta.title}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {isReview
                  ? allDone
                    ? 'Ready to submit'
                    : 'Finish all steps first'
                  : complete
                    ? optional ? `${brandCount} added` : 'Completed'
                    : optional
                      ? 'Optional'
                      : step && step.missing.length
                      ? `${step.missing.length} item${step.missing.length > 1 ? 's' : ''} pending`
                      : 'Pending'}
              </span>
            </span>
            {!complete && !isReview && touched ? (
              <AlertCircle className="mt-1 h-4 w-4 shrink-0 text-[var(--warning)]" />
            ) : !complete && isReview ? (
              <Circle className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/60" />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
