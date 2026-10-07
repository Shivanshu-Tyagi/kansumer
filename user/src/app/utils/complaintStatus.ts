// A Complaint summary, as attached to order.sellerOrders[i].complaints by
// the backend's attachComplaints (see backend/services/orderService.js).
// Unlike returns, complaints have no dedup guard — a sub-order can carry
// several over time — so this is always an array, and "active" means
// anything not yet resolved.
export interface ComplaintSummary {
  _id: string;
  status: 'open' | 'escalated' | 'resolved';
  category: string;
  isOverdue?: boolean;
}

/** Every non-resolved complaint across this order's sub-orders — a sub-order can carry more than one over time. */
export const activeComplaints = (order: any): ComplaintSummary[] =>
  (order?.sellerOrders || []).flatMap((so: any) => so.complaints || []).filter((c: ComplaintSummary) => c.status !== 'resolved');

/** The most recent non-resolved complaint on this order (optionally scoped to one sub-order), if any. */
export const activeComplaint = (order: any, sellerOrderId?: string): ComplaintSummary | null => {
  const sellerOrders = sellerOrderId
    ? order?.sellerOrders?.filter((so: any) => so._id === sellerOrderId)
    : order?.sellerOrders;
  const all: ComplaintSummary[] = (sellerOrders || []).flatMap((so: any) => so.complaints || []);
  return all.find((c) => c.status !== 'resolved') ?? null;
};

export const COMPLAINT_STATUS_LABEL: Record<string, { label: string; description: string }> = {
  open: { label: 'Complaint Open', description: 'Waiting for the seller to respond.' },
  escalated: { label: 'Escalated to Support', description: 'Our team has taken over this complaint.' },
  resolved: { label: 'Resolved', description: 'This complaint has been closed.' },
};
