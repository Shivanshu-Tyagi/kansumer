import React from 'react';
import { CheckCircle2, CircleUser, Link2, Loader2, LockKeyhole, RotateCcw, Send, XCircle } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export interface TicketMessage {
  _id: string;
  authorType: 'seller' | 'admin';
  authorName?: string;
  message: string;
  internal?: boolean;
  createdAt: string;
}
export interface Ticket {
  _id: string;
  ticketNumber: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  subject: string;
  description: string;
  status: 'open' | 'awaiting_seller' | 'resolved' | 'closed';
  messages: TicketMessage[];
  seller?: { name: string; businessName?: string; email?: string };
  relatedOrder?: { _id: string; order?: { orderNumber: string } };
  relatedProduct?: { _id: string; title: string; sku: string };
  assignedTo?: { _id: string; name: string };
  resolution?: string;
  resolvedAt?: string;
  isOverdue?: boolean;
  canReopen?: boolean;
  reopenCount?: number;
  createdAt: string;
  lastActivityAt: string;
}

export const CATEGORY_LABEL: Record<string, string> = {
  payments: 'Payments & settlement',
  orders_shipping: 'Orders & shipping',
  listing: 'Product listing',
  returns_refunds: 'Returns & refunds',
  account: 'Account & KYC',
  technical: 'Technical issue',
  other: 'Something else',
};
export const PRIORITY_LABEL: Record<string, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };

/** The status as the person looking at it should read it (the seller waits on the platform, the platform waits on the seller). */
export const statusLabel = (status: Ticket['status'], viewer: 'seller' | 'admin') =>
  ({
    open: viewer === 'seller' ? 'Waiting for admin reply' : 'Needs a reply',
    awaiting_seller: viewer === 'seller' ? 'Needs your reply' : 'Waiting on seller',
    resolved: 'Resolved',
    closed: 'Closed',
  })[status];

const DOT: Record<string, string> = { open: 'bg-amber-500', awaiting_seller: 'bg-blue-500', resolved: 'bg-green-500', closed: 'bg-slate-400' };
export const statusDot = (status: string) => DOT[status] || 'bg-slate-400';

const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

interface Props {
  ticket: Ticket | null;
  viewer: 'seller' | 'admin';
  onClose: () => void;
  onSend: (message: string, internal: boolean) => Promise<void>;
  onResolve?: (note: string) => Promise<void>; // admin
  onUpdate?: (patch: { priority?: string; assign?: 'me' | null }) => Promise<void>; // admin
  onCloseTicket?: () => Promise<void>; // seller
  onReopen?: (reason: string) => Promise<void>; // seller
}

/** One support conversation, in a side panel. The same component serves both sides; `viewer` decides the controls. */
export function TicketPanel({ ticket: t, viewer, onClose, onSend, onResolve, onUpdate, onCloseTicket, onReopen }: Props) {
  const [draft, setDraft] = React.useState('');
  const [internal, setInternal] = React.useState(false);
  const [mode, setMode] = React.useState<'reply' | 'resolve' | 'reopen'>('reply');
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const id = t?._id;
  const count = t?.messages.length ?? 0;

  React.useEffect(() => { setDraft(''); setNote(''); setInternal(false); setMode('reply'); }, [id]);
  React.useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [id, count]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } finally { setBusy(null); }
  };
  const send = () => draft.trim() && run('send', async () => { await onSend(draft.trim(), internal); setDraft(''); });
  const finished = t?.status === 'resolved' || t?.status === 'closed';

  return (
    <Sheet open={!!t} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg p-0 gap-0 flex flex-col">
        {t && (
          <>
            <SheetHeader className="border-b p-5 pr-12 space-y-2">
              <SheetTitle className="text-base leading-snug">{t.subject}</SheetTitle>
              <SheetDescription asChild>
                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono">{t.ticketNumber}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${statusDot(t.status)}`} aria-hidden />
                    {statusLabel(t.status, viewer)}
                  </span>
                  <span>{CATEGORY_LABEL[t.category] || t.category}</span>
                  {t.priority !== 'normal' && <span className={t.priority === 'urgent' || t.priority === 'high' ? 'font-medium text-destructive' : ''}>{PRIORITY_LABEL[t.priority]} priority</span>}
                  {t.isOverdue && <span className="font-medium text-destructive">Overdue</span>}
                  {!!t.reopenCount && <span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" />Reopened {t.reopenCount}×</span>}
                </div>
              </SheetDescription>
              {viewer === 'admin' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <p className="text-sm mr-auto">
                    <span className="font-medium">{t.seller?.businessName || t.seller?.name}</span>
                    {t.seller?.email && <span className="text-muted-foreground"> · {t.seller.email}</span>}
                  </p>
                  {onUpdate && (
                    <>
                      <Select value={t.priority} onValueChange={(v) => run('priority', () => onUpdate({ priority: v }))}>
                        <SelectTrigger className="h-8 w-[110px] text-xs" aria-label="Priority"><SelectValue /></SelectTrigger>
                        <SelectContent>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={busy !== null} onClick={() => run('assign', () => onUpdate({ assign: t.assignedTo ? null : 'me' }))}>
                        <CircleUser className="h-3.5 w-3.5" />
                        {t.assignedTo ? `${t.assignedTo.name} · unassign` : 'Assign to me'}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </SheetHeader>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="rounded-lg border bg-secondary/40 p-3.5">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Raised {time(t.createdAt)}</p>
                <p className="text-sm whitespace-pre-line">{t.description}</p>
                {(t.relatedOrder || t.relatedProduct) && (
                  <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {t.relatedOrder && <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" />Order <span className="font-mono text-foreground">{t.relatedOrder.order?.orderNumber}</span></span>}
                    {t.relatedProduct && <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" />{t.relatedProduct.title} <span className="font-mono">{t.relatedProduct.sku}</span></span>}
                  </p>
                )}
              </div>

              {t.messages.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">{viewer === 'seller' ? 'No reply yet. The admin usually answers within a day.' : 'No replies yet.'}</p>}
              {t.messages.map((m) => {
                const mine = m.authorType === viewer;
                const reopened = m.message.startsWith('Reopened: ');
                return (
                  <div key={m._id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line ${
                      m.internal ? 'border border-dashed border-amber-400 bg-amber-50 text-amber-950' : mine ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-secondary rounded-bl-md'
                    } ${reopened ? 'ring-1 ring-amber-400' : ''}`}>
                      {m.message}
                    </div>
                    <span className="mt-1 px-1 text-[11px] text-muted-foreground inline-flex items-center gap-1">
                      {m.internal && <LockKeyhole className="h-3 w-3" />}
                      {m.internal ? 'Internal note' : mine ? 'You' : m.authorType === 'admin' ? 'Admin' : m.authorName || 'Seller'} · {time(m.createdAt)}
                    </span>
                  </div>
                );
              })}

              {t.status === 'resolved' && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3.5 text-green-900">
                  <p className="text-[11px] uppercase tracking-wide text-green-700 mb-1 inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" />Resolved{t.resolvedAt ? ` · ${time(t.resolvedAt)}` : ''}</p>
                  <p className="text-sm whitespace-pre-line">{t.resolution}</p>
                </div>
              )}
              {t.status === 'closed' && <p className="text-xs text-muted-foreground text-center inline-flex w-full items-center justify-center gap-1"><XCircle className="h-3.5 w-3.5" />This ticket is closed.</p>}
              <div ref={endRef} />
            </div>

            <div className="border-t p-4 space-y-3 bg-card">
              {/* Seller: reopen a resolved ticket */}
              {viewer === 'seller' && t.status === 'resolved' && onReopen && (
                mode === 'reopen' ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">What is still wrong?</p>
                    <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[70px]" />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setMode('reply')}>Back</Button>
                      <Button size="sm" disabled={note.trim().length < 5 || busy !== null} onClick={() => run('reopen', () => onReopen(note.trim()))}>
                        {busy === 'reopen' && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}Reopen ticket
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{t.canReopen ? 'Not sorted? You can reopen it.' : 'This ticket can no longer be reopened. Raise a new one if you still need help.'}</p>
                    <div className="flex gap-2 shrink-0">
                      {t.canReopen && <Button variant="outline" size="sm" onClick={() => setMode('reopen')}>Reopen</Button>}
                      {onCloseTicket && <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run('close', onCloseTicket)}>Close</Button>}
                    </div>
                  </div>
                )
              )}

              {/* Admin: resolve with a note */}
              {viewer === 'admin' && !finished && mode === 'resolve' && onResolve && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">What was done to resolve it? <span className="font-normal text-muted-foreground">The seller sees this.</span></p>
                  <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Payout released, it should reach your bank within 2 working days." className="min-h-[70px]" />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setMode('reply')}>Back</Button>
                    <Button size="sm" disabled={note.trim().length < 3 || busy !== null} onClick={() => run('resolve', () => onResolve(note.trim()))} className="gap-1.5">
                      {busy === 'resolve' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Resolve ticket
                    </Button>
                  </div>
                </div>
              )}

              {/* Composer */}
              {mode === 'reply' && (viewer === 'admin' ? t.status !== 'closed' : !finished) && (
                <>
                  {viewer === 'admin' && !finished && (
                    <div className="flex gap-1 rounded-lg bg-secondary p-1 text-xs w-fit">
                      <button type="button" onClick={() => setInternal(false)} className={`rounded-md px-3 py-1 ${!internal ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground'}`}>Reply to seller</button>
                      <button type="button" onClick={() => setInternal(true)} className={`rounded-md px-3 py-1 inline-flex items-center gap-1 ${internal ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground'}`}><LockKeyhole className="h-3 w-3" />Internal note</button>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <Textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                      placeholder={internal ? 'Only the platform team sees this…' : 'Write a reply… (Enter to send)'}
                      className={`min-h-[44px] max-h-32 resize-none ${internal ? 'border-amber-400 bg-amber-50/60' : ''}`}
                      aria-label="Reply"
                    />
                    <Button size="icon" onClick={send} disabled={!draft.trim() || busy !== null} aria-label="Send" className="shrink-0">
                      {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between">
                    {viewer === 'seller' && onCloseTicket && !finished ? (
                      <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run('close', onCloseTicket)}>Close ticket</Button>
                    ) : <span />}
                    {viewer === 'admin' && !finished && onResolve && (
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setMode('resolve')}><CheckCircle2 className="h-4 w-4" />Mark resolved</Button>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
