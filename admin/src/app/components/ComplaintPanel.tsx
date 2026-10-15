import React from 'react';
import { ArrowUpCircle, CheckCircle2, Loader2, RotateCcw, Send } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/sheet';

export interface PanelComplaint {
  _id: string;
  order?: { _id: string; orderNumber: string };
  customer?: { name: string; email?: string };
  seller?: { name: string; businessName?: string };
  category: string;
  description: string;
  status: 'open' | 'escalated' | 'resolved';
  messages: { _id: string; authorType: 'customer' | 'seller' | 'admin'; message: string; createdAt: string }[];
  resolution?: string;
  resolvedAt?: string;
  isOverdue?: boolean;
  reopenCount?: number;
  createdAt: string;
}

interface Props {
  complaint: PanelComplaint | null;
  /** Whose screen this is — their own messages sit on the right */
  viewer: 'seller' | 'admin';
  categoryLabel: Record<string, string>;
  onClose: () => void;
  onSend: (message: string) => Promise<void>;
  onResolve: (note: string) => Promise<void>;
  onEscalate?: () => Promise<void>;
  quickReplies?: string[];
}

const WHO: Record<string, string> = { customer: 'Customer', seller: 'Seller', admin: 'Platform team' };
const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const ago = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
  return h < 1 ? 'less than an hour ago' : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};

/** One conversation: the original complaint, the thread, and a composer pinned to the bottom. */
export function ComplaintPanel({ complaint: c, viewer, categoryLabel, onClose, onSend, onResolve, onEscalate, quickReplies = [] }: Props) {
  const [draft, setDraft] = React.useState('');
  const [note, setNote] = React.useState('');
  const [resolving, setResolving] = React.useState(false);
  const [busy, setBusy] = React.useState<'send' | 'resolve' | 'escalate' | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const id = c?._id;
  const count = c?.messages.length ?? 0;

  // A different complaint starts clean; a new message scrolls the thread to the end
  React.useEffect(() => { setDraft(''); setNote(''); setResolving(false); }, [id]);
  React.useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [id, count]);

  const run = async (kind: 'send' | 'resolve' | 'escalate', fn: () => Promise<void>) => {
    setBusy(kind);
    try { await fn(); } finally { setBusy(null); }
  };
  const send = () => draft.trim() && run('send', async () => { await onSend(draft.trim()); setDraft(''); });
  const resolved = c?.status === 'resolved';

  return (
    <Sheet open={!!c} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg p-0 gap-0 flex flex-col">
        {c && (
          <>
            <SheetHeader className="border-b p-5 pr-12 space-y-1.5">
              <SheetTitle className="flex items-center gap-2 text-base">
                <span className="font-mono">{c.order?.orderNumber}</span>
                <span className="text-muted-foreground font-normal">· {categoryLabel[c.category] || c.category}</span>
              </SheetTitle>
              <SheetDescription asChild>
                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${resolved ? 'bg-green-500' : c.status === 'escalated' ? 'bg-rose-500' : 'bg-amber-500'}`} aria-hidden />
                    {resolved ? 'Resolved' : c.status === 'escalated' ? 'Escalated' : 'Open'}
                  </span>
                  <span>Raised {ago(c.createdAt)}</span>
                  {c.isOverdue && <span className="font-medium text-destructive">Overdue</span>}
                  {!!c.reopenCount && <span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" />Reopened {c.reopenCount}×</span>}
                </div>
              </SheetDescription>
              <p className="text-sm">
                <span className="font-medium">{c.customer?.name}</span>
                {viewer === 'admin' && c.seller && <span className="text-muted-foreground"> vs {c.seller.businessName || c.seller.name}</span>}
              </p>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="rounded-lg border bg-secondary/40 p-3.5">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Complaint · {time(c.createdAt)}</p>
                <p className="text-sm whitespace-pre-line">{c.description}</p>
              </div>

              {c.messages.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No replies yet{viewer === 'seller' && !resolved ? ': a quick reply helps keep the customer calm.' : '.'}</p>}
              {c.messages.map((m) => {
                const mine = m.authorType === viewer;
                const reopened = m.message.startsWith('Reopened: ');
                return (
                  <div key={m._id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line ${mine ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-secondary rounded-bl-md'} ${reopened ? 'ring-1 ring-amber-400' : ''}`}>
                      {m.message}
                    </div>
                    <span className="mt-1 px-1 text-[11px] text-muted-foreground">{mine ? 'You' : WHO[m.authorType]} · {time(m.createdAt)}</span>
                  </div>
                );
              })}

              {resolved && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3.5 text-green-900">
                  <p className="text-[11px] uppercase tracking-wide text-green-700 mb-1 inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" />Resolved{c.resolvedAt ? ` · ${time(c.resolvedAt)}` : ''}</p>
                  <p className="text-sm whitespace-pre-line">{c.resolution || 'Marked resolved.'}</p>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {!resolved && (
              <div className="border-t p-4 space-y-3 bg-card">
                {resolving ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">What was done to fix it?</p>
                    <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Replacement sent, refund issued…" className="min-h-[70px]" />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setResolving(false)}>Back</Button>
                      <Button size="sm" disabled={note.trim().length < 3 || busy !== null} onClick={() => run('resolve', () => onResolve(note.trim()))} className="gap-1.5">
                        {busy === 'resolve' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Resolve complaint
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {quickReplies.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {quickReplies.map((q) => (
                          <button key={q} type="button" onClick={() => setDraft((d) => (d ? `${d} ${q}` : q))} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors">{q}</button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-end gap-2">
                      <Textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                        placeholder="Write a reply… (Enter to send)"
                        className="min-h-[44px] max-h-32 resize-none"
                        aria-label="Reply"
                      />
                      <Button size="icon" onClick={send} disabled={!draft.trim() || busy !== null} aria-label="Send reply" className="shrink-0">
                        {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      </Button>
                    </div>
                    <div className="flex items-center justify-between">
                      {onEscalate && c.status === 'open' ? (
                        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run('escalate', onEscalate)} className="gap-1.5 text-rose-600 hover:text-rose-700">
                          <ArrowUpCircle className="h-4 w-4" />Escalate
                        </Button>
                      ) : <span />}
                      <Button variant="outline" size="sm" onClick={() => setResolving(true)} className="gap-1.5"><CheckCircle2 className="h-4 w-4" />Mark resolved</Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
