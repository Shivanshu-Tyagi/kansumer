import { cn } from './ui/utils';

// Mirrors backend/services/orderService.js's STATUS_RANK exactly — the
// forward-shipping progression a SellerOrder normally moves through. Every
// status outside this map (cancelled/failed_delivery/rto/returned) is a
// terminal/exceptional state and is never plotted on this ranked line — see
// EXCLUDED_FROM_PROGRESS in that same file, which treats them the same way.
// There is no real "Confirmed" stage anywhere in the backend's SellerOrder
// enum — only pending/processing/shipped/in_transit/out_for_delivery/delivered
// exist, so this timeline shows exactly those six, nothing invented.
const STAGES: { key: string; label: string; rank: number }[] = [
  { key: 'pending', label: 'Ordered', rank: 0 },
  { key: 'processing', label: 'Processing', rank: 1 },
  { key: 'shipped', label: 'Shipped', rank: 2 },
  { key: 'in_transit', label: 'In transit', rank: 3 },
  { key: 'out_for_delivery', label: 'Out for delivery', rank: 4 },
  { key: 'delivered', label: 'Delivered', rank: 5 },
];

const TERMINAL_LABEL: Record<string, string> = {
  cancelled: 'Cancelled',
  failed_delivery: 'Delivery attempt failed',
  rto: 'Returned to seller',
  returned: 'Returned & refunded',
};

const fmt = (d?: string | Date) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : undefined;

interface SellerOrderLike {
  status: string;
  createdAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  lastCourierUpdateAt?: string;
}

/** One shipment's real journey — a vertical waypoint route, not a generic horizontal stepper. Only ever shows a real stored timestamp, never a guessed ETA. */
export const RouteTimeline = ({ sellerOrder }: { sellerOrder: SellerOrderLike }) => {
  const terminalLabel = TERMINAL_LABEL[sellerOrder.status];
  if (terminalLabel) {
    return (
      <div className="flex items-start gap-3.5">
        <span className="h-4 w-4 rounded-full bg-[var(--destructive)] mt-0.5 shrink-0" />
        <div>
          <div className="text-sm font-semibold text-[var(--destructive)]">{terminalLabel}</div>
          {sellerOrder.cancelledAt && (
            <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{fmt(sellerOrder.cancelledAt)}</div>
          )}
        </div>
      </div>
    );
  }

  const currentRank = STAGES.find((s) => s.key === sellerOrder.status)?.rank ?? 0;

  return (
    <div className="flex flex-col">
      {STAGES.map((stage, i) => {
        const reached = stage.rank <= currentRank;
        const isCurrent = stage.rank === currentRank;
        const isLast = i === STAGES.length - 1;
        const timestamp =
          stage.key === 'pending' ? sellerOrder.createdAt
          : stage.key === 'shipped' ? sellerOrder.shippedAt
          : stage.key === 'delivered' ? sellerOrder.deliveredAt
          : isCurrent && (sellerOrder.status === 'in_transit' || sellerOrder.status === 'out_for_delivery')
            ? sellerOrder.lastCourierUpdateAt
          : undefined;

        return (
          <div key={stage.key} className={cn('flex items-start gap-3.5', !isLast && 'pb-5')}>
            <div className="flex flex-col items-center self-stretch shrink-0">
              <span
                className={cn(
                  'h-4 w-4 rounded-full shrink-0',
                  reached ? 'bg-[var(--primary)]' : 'bg-[var(--card)] border-2 border-[var(--border)]',
                  isCurrent && 'ring-4 ring-[var(--accent-tint)]',
                )}
              />
              {!isLast && (
                <span className={cn('w-0.5 flex-1 mt-1', reached && stage.rank < currentRank ? 'bg-[var(--primary)]' : 'bg-[var(--border)]')} />
              )}
            </div>
            <div className="pt-0">
              <div className={cn('text-sm font-semibold', reached ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]', isCurrent && 'text-[var(--primary)]')}>
                {stage.label}
              </div>
              {timestamp && <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{fmt(timestamp)}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
};
