// A ReturnCase, as attached to order.sellerOrders[i].returnCase by the
// backend's attachReturnCases (see backend/services/orderService.js) —
// deliberately never includes 'rejected', since a rejected case must not
// block a fresh return request on the same sub-order.
export interface ReturnCaseSummary {
  _id: string;
  status: 'requested' | 'approved' | 'pickup_scheduled' | 'picked_up' | 'in_transit' | 'received' | 'refunded';
  isOverdue?: boolean;
  refundAmount?: number;
}

/** The first active (non-rejected) return case on any sub-order of this order, if any. */
export const activeReturnCase = (order: any): ReturnCaseSummary | null =>
  order?.sellerOrders?.find((so: any) => so.returnCase)?.returnCase ?? null;

export const RETURN_STATUS_LABEL: Record<string, { label: string; description: string }> = {
  requested: { label: 'Return Requested', description: 'Waiting for the seller to review your request.' },
  approved: { label: 'Return Approved', description: 'Pickup is being arranged.' },
  pickup_scheduled: { label: 'Pickup Scheduled', description: 'A courier will collect the item soon.' },
  picked_up: { label: 'Item Picked Up', description: 'On its way back to the seller.' },
  in_transit: { label: 'Return In Transit', description: 'The returned item is moving back to the seller.' },
  received: { label: 'Return Received', description: 'The seller is inspecting the returned item.' },
  refunded: { label: 'Refunded', description: 'Your refund has been processed.' },
};
