import { useEffect, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchComplaintById, addComplaintMessage, reopenComplaint } from '../store/complaintsSlice';
import { ArrowLeft, Send, XCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { OrderTimelineSkeleton } from '../components/Skeletons';
import { toast } from 'sonner';
import { clockTime, progressLine } from '../utils/complaintTime';

const CATEGORY_LABEL: Record<string, string> = {
  product_quality: 'Product Quality',
  delivery_delay: 'Delivery Delay',
  wrong_item: 'Wrong Item',
  seller_unresponsive: 'Seller Unresponsive',
  other: 'Other',
};

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-amber-100 text-amber-700',
  escalated: 'bg-orange-100 text-orange-700',
  resolved: 'bg-green-100 text-green-700',
};

export const ComplaintDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { current: complaint, loading, error } = useSelector((state: RootState) => state.complaints);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const msgCount = (complaint as any)?.messages?.length ?? 0;
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }); }, [msgCount]);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (id) dispatch(fetchComplaintById(id));
  }, [dispatch, id]);

  const handleSend = async () => {
    if (!id || !reply.trim()) return;
    setSending(true);
    try {
      await dispatch(addComplaintMessage({ id, message: reply.trim() })).unwrap();
      setReply('');
    } catch (err: any) {
      toast.error(err || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleReopen = async () => {
    if (!id || reason.trim().length < 5) return;
    setSending(true);
    try {
      await dispatch(reopenComplaint({ id, reason: reason.trim() })).unwrap();
      setReason('');
      setReopening(false);
      toast.success('Complaint reopened — the seller has been told');
    } catch (err: any) {
      toast.error(err || 'Could not reopen this complaint');
    } finally {
      setSending(false);
    }
  };

  if (loading && !complaint) return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <OrderTimelineSkeleton />
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white p-10 rounded-lg border border-[var(--border)] shadow-xl text-center max-w-md">
        <div className="h-20 w-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6 text-red-500">
          <XCircle className="h-10 w-10" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">Could not load this complaint</h2>
        <p className="text-[var(--muted-foreground)] mb-8 font-medium">{error}</p>
        <Link to="/complaints"><button className="w-full h-14 rounded-lg font-bold bg-[var(--primary)] text-white">Back to Complaints</button></Link>
      </div>
    </div>
  );

  if (!complaint) return null;

  const c: any = complaint;

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-center gap-4 mb-10">
          <button onClick={() => navigate('/complaints')} className="h-12 w-12 bg-white rounded-lg border border-[var(--border)] flex items-center justify-center shadow-sm hover:bg-[var(--secondary)] transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="font-display text-3xl text-[var(--foreground)] tracking-tight">{CATEGORY_LABEL[c.category] || c.category}</h1>
            <p className="text-[var(--muted-foreground)] font-medium">
              Order <Link to={`/track-order/${c.order?._id}`} className="underline hover:text-[var(--accent)]">#{c.order?.orderNumber}</Link>
              {' · '}Sold by {c.seller?.businessName || c.seller?.name}
            </p>
          </div>
          <span className={`${STATUS_BADGE[c.status] || 'bg-gray-100 text-gray-700'} rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider shrink-0`}>
            {c.status}
          </span>
        </div>

        <div className="bg-white rounded-lg border border-[var(--border)] p-8 md:p-12 shadow-sm">
          <div className="mb-8 pb-8 border-b border-[var(--border)]">
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-2">What you told us · {clockTime(c.createdAt)}</p>
            <p className="text-[var(--foreground)] font-medium">{c.description}</p>
            <p className="mt-4 text-sm font-semibold text-[var(--foreground)]/70">{progressLine(c)}{c.reopenCount ? ` · reopened ${c.reopenCount}×` : ''}</p>
            {c.isOverdue && (
              <span className="inline-block mt-4 bg-red-100 text-red-700 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                Taking longer than usual — flagged for our team
              </span>
            )}
          </div>

          <div className="space-y-4 mb-8">
            {c.messages?.length === 0 && (
              <p className="text-sm text-[var(--muted-foreground)] text-center py-6">No replies yet</p>
            )}
            {c.messages?.map((m: any) => (
              <div
                key={m._id}
                className={`max-w-[85%] rounded-lg p-4 ${
                  m.authorType === 'customer'
                    ? 'ml-auto bg-[var(--accent-tint)] text-[var(--foreground)]'
                    : 'bg-[var(--secondary)] text-[var(--foreground)]'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-60 mb-1">
                  {m.authorType === 'customer' ? 'You' : m.authorType === 'admin' ? 'Our team' : 'Seller'} · {clockTime(m.createdAt)}
                </p>
                <p className="font-medium whitespace-pre-line">{m.message}</p>
              </div>
            ))}
          </div>

          <div ref={endRef} />
          {c.status === 'resolved' ? (
            <div className="bg-green-50 border border-green-100 rounded-lg p-6 flex items-start gap-4">
              <CheckCircle2 className="h-6 w-6 text-green-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-green-700 mb-1">Resolution</p>
                <p className="text-green-900 font-medium">{c.resolution || 'This complaint has been marked resolved.'}</p>
                {reopening ? (
                  <div className="mt-4 space-y-3">
                    <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is still wrong?" className="min-h-[80px] rounded-xl bg-white" />
                    <div className="flex gap-3">
                      <Button onClick={handleReopen} disabled={sending || reason.trim().length < 5} className="rounded-xl font-bold">Reopen complaint</Button>
                      <Button variant="ghost" onClick={() => setReopening(false)} className="rounded-xl font-bold">Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setReopening(true)} className="mt-3 text-sm font-bold text-green-800 underline underline-offset-2">Not fixed? Reopen this complaint</button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Type a reply..."
                className="min-h-[80px] rounded-xl border-[var(--border)]"
              />
              <Button onClick={handleSend} disabled={sending || !reply.trim()} className="h-auto px-6 rounded-xl font-bold shrink-0">
                <Send className="h-4 w-4 mr-2" /> Send
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
