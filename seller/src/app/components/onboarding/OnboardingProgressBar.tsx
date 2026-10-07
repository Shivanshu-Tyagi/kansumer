import React from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ClipboardList, ArrowRight, Clock, XCircle, Hourglass } from 'lucide-react';
import type { OnboardingProgress, OnboardingMeta } from '../../types/onboarding';
import { STATUS_META } from '../../data/onboardingConstants';
import { cn } from '../ui/utils';

export function OnboardingStatusBadge({ status }: { status?: string }) {
  const meta = STATUS_META[status || 'draft'] || STATUS_META.draft;
  const Icon =
    status === 'approved'
      ? CheckCircle2
      : status === 'rejected'
        ? XCircle
        : status === 'submitted' || status === 'under_review'
          ? Hourglass
          : Clock;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        meta.className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {meta.label}
    </span>
  );
}

interface BarProps {
  percent: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

/** Thin gradient progress bar (colour shifts as the seller gets closer to 100%). */
export function ProgressBar({ percent, className, size = 'md', showLabel }: BarProps) {
  const value = Math.max(0, Math.min(100, Math.round(percent || 0)));
  const color =
    value >= 100
      ? 'from-[var(--success)] to-emerald-500'
      : value >= 60
        ? 'from-[var(--info)] to-[var(--accent)]'
        : value >= 30
          ? 'from-[var(--warning)]/70 to-[var(--warning)]'
          : 'from-rose-400 to-[var(--destructive)]';
  const h = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-3' : 'h-2';
  return (
    <div className={cn('w-full', className)}>
      <div
        className={cn('w-full overflow-hidden rounded-full bg-secondary', h)}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Onboarding completion"
      >
        <div
          className={cn('h-full rounded-full bg-gradient-to-r transition-all duration-500 ease-out', color)}
          style={{ width: `${value}%` }}
        />
      </div>
      {showLabel && (
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{value}% complete</span>
          <span>{100 - value}% remaining</span>
        </div>
      )}
    </div>
  );
}

interface CardProps {
  progress: OnboardingProgress | null;
  onboarding?: OnboardingMeta;
  compact?: boolean;
  className?: string;
}

/**
 * Dashboard / header card: "Your onboarding is 45% complete" with bar,
 * step count, status and a link to continue.
 */
export function OnboardingProgressCard({ progress, onboarding, compact, className }: CardProps) {
  const percent = progress?.percent ?? onboarding?.completionPercent ?? 0;
  const status = onboarding?.status || 'draft';
  const isApproved = status === 'approved';
  const done = progress?.completedCount ?? 0;
  const total = progress?.totalSteps ?? 9;
  const nextStep = progress?.steps.find((s) => !s.complete);

  const headline = isApproved
    ? 'Your seller account is verified'
    : percent >= 100
      ? status === 'submitted' || status === 'under_review'
        ? 'Onboarding submitted — verification in progress'
        : 'All details filled — submit for verification'
      : `Your onboarding is ${percent}% complete`;

  const sub = isApproved
    ? 'You can list products and receive payouts to your registered bank account.'
    : percent >= 100
      ? status === 'submitted' || status === 'under_review'
        ? 'Our team usually verifies documents within 2–3 working days.'
        : 'Review your details once and submit to start selling on KANSUMER.'
      : nextStep
        ? `Next: ${nextStep.label}${nextStep.missing.length ? ` — ${nextStep.missing[0]}` : ''}`
        : 'Complete your profile to start selling.';

  return (
    <div
      className={cn(
        'rounded-xl border bg-white p-5 shadow-sm',
        isApproved ? 'border-[var(--success)]/25 bg-[var(--success)]/5' : 'border-[var(--info)]/25 bg-gradient-to-br from-[var(--info)]/5 to-white',
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white',
              isApproved ? 'bg-[var(--success)]' : 'bg-[var(--info)]',
            )}
          >
            {isApproved ? <CheckCircle2 className="h-5 w-5" /> : <ClipboardList className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-foreground">{headline}</h3>
              <OnboardingStatusBadge status={status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>
          </div>
        </div>
        {!isApproved && (
          <Link
            to="/onboarding"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--info)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--info)]"
          >
            {percent >= 100 ? 'Review & submit' : percent > 0 ? 'Continue onboarding' : 'Start onboarding'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {!compact && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">
              {done} of {total} steps complete
            </span>
            <span className="font-semibold text-foreground">{percent}%</span>
          </div>
          <ProgressBar percent={percent} size="lg" />
          {progress && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {progress.steps.map((s) => (
                <span
                  key={s.key}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]',
                    s.complete
                      ? 'border-[var(--success)]/25 bg-[var(--success)]/5 text-[var(--success)]'
                      : 'border-border bg-white text-muted-foreground',
                  )}
                >
                  {s.complete ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-border" />}
                  {s.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
