import React from 'react';
import { Badge } from './ui/badge';

/**
 * A small, fixed set of semantic buckets — every real status string this
 * app uses maps into exactly one of these five, instead of each literal
 * status getting its own ad hoc color (which only grows over time and
 * stops meaning anything). Bucket colors match the shared tokens in
 * theme.css (success/warning/destructive/info) so a status badge always
 * means the same thing everywhere it appears.
 */
type Bucket = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const BUCKET_CLASS: Record<Bucket, string> = {
  neutral: 'bg-secondary text-muted-foreground border-border',
  info: 'bg-[var(--info)]/10 text-[var(--info)] border-[var(--info)]/25',
  success: 'bg-[var(--success)]/10 text-[var(--success)] border-[var(--success)]/25',
  warning: 'bg-[var(--warning)]/10 text-[var(--warning)] border-[var(--warning)]/25',
  danger: 'bg-[var(--destructive)]/10 text-[var(--destructive)] border-[var(--destructive)]/25',
};

// Every literal status string this app produces, mapped once. Add new
// statuses here rather than inventing a new color for them.
const STATUS_BUCKET: Record<string, Bucket> = {
  pending: 'neutral',
  draft: 'neutral',
  requested: 'neutral',
  open: 'warning',
  escalated: 'danger',

  confirmed: 'info',
  processing: 'info',
  shipped: 'info',
  'in transit': 'info',
  'out for delivery': 'info',
  'pickup scheduled': 'info',
  'picked up': 'info',
  'under review': 'info',
  'submitted': 'info',

  approved: 'success',
  delivered: 'success',
  active: 'success',
  verified: 'success',
  received: 'success',
  resolved: 'success',
  completed: 'success',

  'low stock': 'warning',
  overdue: 'warning',
  flagged: 'warning',
  'action needed': 'warning',
  partially_refunded: 'warning',
  'partially refunded': 'warning',

  rejected: 'danger',
  blocked: 'danger',
  cancelled: 'danger',
  canceled: 'danger',
  rto: 'danger',
  'failed delivery': 'danger',
  'returned to sender': 'danger',
  inactive: 'neutral',
  refunded: 'success',
  returned: 'success',
};

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const key = String(status || '').toLowerCase().replace(/_/g, ' ').trim();
  const bucket = STATUS_BUCKET[key] || 'neutral';
  const label = String(status || '')
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  return (
    <Badge variant="outline" className={`border ${BUCKET_CLASS[bucket]}`}>
      {label}
    </Badge>
  );
}
