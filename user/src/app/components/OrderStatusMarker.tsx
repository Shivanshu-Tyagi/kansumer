import { cn } from './ui/utils';

// Single source of truth for every real status string this app shows a
// customer — SellerOrder.STATUSES (backend/models/SellerOrder.js) plus the
// aggregated Order-level values orderService.computeOverallStatus can return
// (which is always one of the same strings). Never invent a status here that
// isn't one of these — the whole point is no more per-page ad hoc color maps.
const STATUS_META: Record<string, { label: string; tone: 'pending' | 'active' | 'success' | 'destructive' }> = {
  pending: { label: 'Pending', tone: 'pending' },
  processing: { label: 'Processing', tone: 'active' },
  shipped: { label: 'Shipped', tone: 'active' },
  in_transit: { label: 'In transit', tone: 'active' },
  out_for_delivery: { label: 'Out for delivery', tone: 'active' },
  delivered: { label: 'Delivered', tone: 'success' },
  failed_delivery: { label: 'Delivery failed', tone: 'destructive' },
  rto: { label: 'Returned to seller', tone: 'destructive' },
  cancelled: { label: 'Cancelled', tone: 'pending' },
  returned: { label: 'Returned & refunded', tone: 'success' },
};

const TONE_DOT: Record<string, string> = {
  pending: 'bg-[var(--muted-foreground)]',
  active: 'bg-[var(--primary)]',
  success: 'bg-[var(--success)]',
  destructive: 'bg-[var(--destructive)]',
};

const TONE_TEXT: Record<string, string> = {
  pending: 'text-[var(--muted-foreground)]',
  active: 'text-[var(--primary)]',
  success: 'text-[var(--success)]',
  destructive: 'text-[var(--destructive)]',
};

interface OrderStatusMarkerProps {
  status: string;
  className?: string;
  /** Overrides the built-in label — used for a few order-level states
   * (e.g. "Partially shipped") that describe a mix of sub-order statuses
   * rather than any single one of them. */
  label?: string;
  dotOnly?: boolean;
}

/** The one place a customer-facing order/shipment status becomes a dot + label — replaces every ad hoc colored pill badge in the app. */
export const OrderStatusMarker = ({ status, className, label, dotOnly }: OrderStatusMarkerProps) => {
  const meta = STATUS_META[status] || { label: label || status, tone: 'pending' as const };
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className={cn('h-2 w-2 rounded-full shrink-0', TONE_DOT[meta.tone])} />
      {!dotOnly && (
        <span className={cn('text-sm font-semibold', TONE_TEXT[meta.tone])}>{label || meta.label}</span>
      )}
    </span>
  );
};
