export const timeAgo = (iso?: string) => {
  if (!iso) return '';
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m < 2 ? 'just now' : `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
};

export const clockTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** One line saying where a complaint stands, from the customer's point of view. */
export const progressLine = (c: any): string => {
  if (c.status === 'resolved') return `Resolved ${timeAgo(c.resolvedAt)}`;
  const last = c.messages?.[c.messages.length - 1];
  if (!last) return c.status === 'escalated' ? 'Our team is looking into it' : "Waiting for the seller's first reply";
  const who = last.authorType === 'customer' ? 'You' : last.authorType === 'admin' ? 'Our team' : 'The seller';
  return last.authorType === 'customer' ? `You replied ${timeAgo(last.createdAt)}, waiting for a response` : `${who} replied ${timeAgo(last.createdAt)}`;
};
