// One place for how an order status reads, so the Orders list and the order
// page never disagree. Colour only where the seller has something to do or
// something went wrong; everything else is a neutral/blue dot.
export const ORDER_STATUS: Record<string, { label: string; dot: string; text?: string }> = {
  pending: { label: 'To accept', dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]' },
  processing: { label: 'To ship', dot: 'bg-[var(--info)]' },
  shipped: { label: 'Shipped', dot: 'bg-[var(--info)]' },
  in_transit: { label: 'In transit', dot: 'bg-[var(--info)]' },
  out_for_delivery: { label: 'Out for delivery', dot: 'bg-[var(--info)]' },
  delivered: { label: 'Delivered', dot: 'bg-[var(--success)]' },
  failed_delivery: { label: 'Delivery failed', dot: 'bg-[var(--destructive)]', text: 'text-[var(--destructive)]' },
  rto: { label: 'Returning to you', dot: 'bg-[var(--destructive)]', text: 'text-[var(--destructive)]' },
  cancelled: { label: 'Cancelled', dot: 'bg-muted-foreground/50', text: 'text-muted-foreground' },
  returned: { label: 'Returned', dot: 'bg-muted-foreground/50', text: 'text-muted-foreground' },
};

export function StatusDot({ status, className = 'text-sm' }: { status: string; className?: string }) {
  const s = ORDER_STATUS[status] || { label: status, dot: 'bg-muted-foreground/50' };
  return (
    <span className={`inline-flex items-center gap-2 ${className} ${s.text || ''}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

/** Dot + label for any status map (returns, complaints …) shaped like ORDER_STATUS. */
export function DotLabel({ s, className = 'text-sm' }: { s: { label: string; dot: string; text?: string }; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className} ${s.text || ''}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}
