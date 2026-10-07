import React from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Clock, PackageX, MessageCircleWarning, RotateCcw, CheckCircle2 } from 'lucide-react';

interface NextActionsProps {
  dispatchOverdueCount?: number;
  pendingOrders?: number;
  lowStockProducts?: number;
  openComplaintsCount?: number;
  pendingReturnsCount?: number;
}

interface Chip {
  key: string;
  count: number;
  label: (n: number) => string;
  to: string;
  icon: React.ElementType;
  tone: 'danger' | 'warning' | 'info';
}

const TONE_CLASS: Record<Chip['tone'], string> = {
  danger: 'bg-[var(--destructive)]/10 text-[var(--destructive)] border-[var(--destructive)]/25 hover:bg-[var(--destructive)]/15',
  warning: 'bg-[var(--warning)]/10 text-[var(--warning)] border-[var(--warning)]/25 hover:bg-[var(--warning)]/15',
  info: 'bg-[var(--info)]/10 text-[var(--info)] border-[var(--info)]/25 hover:bg-[var(--info)]/15',
};

/**
 * "What needs my attention right now" instead of another static number —
 * every chip is real, counted from data this dashboard already fetches
 * (or a small backend addition to /api/seller/stats), and only renders
 * when its count is actually > 0. An empty strip (all caught up) is a
 * real, honest signal too, not a placeholder.
 */
export function NextActions({
  dispatchOverdueCount = 0,
  pendingOrders = 0,
  lowStockProducts = 0,
  openComplaintsCount = 0,
  pendingReturnsCount = 0,
}: NextActionsProps) {
  const chips: Chip[] = [
    {
      key: 'overdue',
      count: dispatchOverdueCount,
      label: (n) => `${n} order${n === 1 ? '' : 's'} overdue for dispatch`,
      to: '/orders',
      icon: Clock,
      tone: 'danger',
    },
    {
      key: 'pending',
      count: pendingOrders,
      label: (n) => `${n} order${n === 1 ? '' : 's'} pending`,
      to: '/orders',
      icon: AlertTriangle,
      tone: 'info',
    },
    {
      key: 'lowstock',
      count: lowStockProducts,
      label: (n) => `${n} product${n === 1 ? '' : 's'} low on stock`,
      to: '/inventory',
      icon: PackageX,
      tone: 'warning',
    },
    {
      key: 'complaints',
      count: openComplaintsCount,
      label: (n) => `${n} complaint${n === 1 ? '' : 's'} awaiting your response`,
      to: '/complaints',
      icon: MessageCircleWarning,
      tone: 'warning',
    },
    {
      key: 'returns',
      count: pendingReturnsCount,
      label: (n) => `${n} return${n === 1 ? '' : 's'} awaiting your decision`,
      to: '/refunds',
      icon: RotateCcw,
      tone: 'warning',
    },
  ].filter((c) => c.count > 0);

  if (chips.length === 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
        All caught up — nothing needs your attention right now.
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2.5">
      {chips.map((chip) => (
        <Link
          key={chip.key}
          to={chip.to}
          className={`flex items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${TONE_CLASS[chip.tone]}`}
        >
          <chip.icon className="h-4 w-4 shrink-0" />
          {chip.label(chip.count)}
        </Link>
      ))}
    </div>
  );
}
