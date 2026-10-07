import { BadgeCheck } from 'lucide-react';
import { cn } from './ui/utils';

interface VerifiedSealProps {
  /** Compact: icon + label inline (product/brand cards). Full: larger stamp with a caption line (brand pages, trust bar). */
  variant?: 'compact' | 'full';
  label?: string;
  caption?: string;
  className?: string;
  /** Native title tooltip. Defaults to a sentence built from label, since this mark always needs a hover explanation of what "verified" means here. */
  title?: string;
}

/**
 * The one place "verified" is ever rendered. Oxblood is reserved for this
 * exact meaning across the app — never reused for errors/destructive states
 * (see theme.css) so this mark stays trustworthy at a glance.
 */
export const VerifiedSeal = ({ variant = 'compact', label = 'Verified', caption, className, title }: VerifiedSealProps) => {
  const resolvedTitle = title ?? (label ? `${label} — checked and compliant` : 'Verified — checked and compliant');

  if (variant === 'full') {
    return (
      <div className={cn('flex items-center gap-3', className)} title={resolvedTitle}>
        <div className="h-11 w-11 rounded-full border-2 border-[var(--accent)] flex items-center justify-center shrink-0 bg-[var(--accent-tint)]">
          <BadgeCheck className="h-5 w-5 text-[var(--accent)]" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">{label}</p>
          {caption && <p className="text-xs font-mono text-[var(--muted-foreground)] tracking-wide">{caption}</p>}
        </div>
      </div>
    );
  }

  return (
    <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]', className)} title={resolvedTitle}>
      <BadgeCheck className="h-3.5 w-3.5" />
      {label}
    </span>
  );
};
