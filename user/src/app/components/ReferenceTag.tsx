import { cn } from './ui/utils';

interface ReferenceTagProps {
  /** e.g. "REF" or "VERIFIED". Always a real field's value follows — never invented. */
  label: string;
  value: string;
  className?: string;
}

/**
 * The "ledger" signature device: a small monospace reference tag pairing a
 * real database value (SKU, order number, brand verification year) with a
 * short caps label. Never render this with a placeholder/invented value —
 * omit the tag entirely if the underlying field isn't available.
 */
export const ReferenceTag = ({ label, value, className }: ReferenceTagProps) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted-foreground)]',
      className,
    )}
  >
    <span className="opacity-70">{label}</span>
    <span className="text-[var(--foreground)]">{value}</span>
  </span>
);
