import { useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchReturnById } from '../store/returnsSlice';
import { ArrowLeft, XCircle, RotateCcw } from 'lucide-react';
import { OrderTimelineSkeleton } from '../components/Skeletons';

export const ReturnDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { current: returnCase, loading, error } = useSelector((state: RootState) => state.returns);

  useEffect(() => {
    if (id) dispatch(fetchReturnById(id));
  }, [dispatch, id]);

  if (loading && !returnCase) return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <OrderTimelineSkeleton />
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white p-10 rounded-lg border border-[var(--border)] shadow-xl text-center max-w-md">
        <div className="h-20 w-20 bg-[var(--destructive)]/10 rounded-full flex items-center justify-center mx-auto mb-6 text-[var(--destructive)]">
          <XCircle className="h-10 w-10" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">Could not load this return</h2>
        <p className="text-[var(--muted-foreground)] mb-8 font-medium">{error}</p>
        <Link to="/returns"><button className="w-full h-14 rounded-lg font-bold bg-[var(--primary)] text-white">Back to Returns</button></Link>
      </div>
    </div>
  );

  if (!returnCase) return null;

  const r: any = returnCase;

  // Data-driven, not a fixed-length array like the shipping timeline — a
  // return doesn't always pass through every stage, and 'rejected' cuts the
  // whole thing short right after the seller's decision.
  const steps: { label: string; at: string | undefined | null }[] = [
    { label: 'Return requested', at: r.createdAt },
  ];
  if (r.status === 'rejected') {
    steps.push({ label: 'Rejected by seller', at: r.sellerDecision?.decidedAt });
  } else {
    if (r.sellerDecision?.decidedAt) steps.push({ label: 'Approved by seller', at: r.sellerDecision.decidedAt });
    if (r.pickupScheduledAt) steps.push({ label: 'Pickup scheduled', at: r.pickupScheduledAt });
    if (r.pickedUpAt) steps.push({ label: 'Item picked up', at: r.pickedUpAt });
    if (r.receivedAt) steps.push({ label: `Received by seller${r.inspectionResult !== 'pending' ? ` — inspection ${r.inspectionResult}` : ''}`, at: r.receivedAt });
    if (r.refundedAt) steps.push({ label: `Refunded ₹${(r.refundAmount || 0).toLocaleString()}`, at: r.refundedAt });
  }

  // One combined row list (real steps + an optional "still pending" row) so
  // the connecting-line/spacing logic below only has to ask "am I the last
  // row overall", not juggle the return's status separately.
  const isTerminal = r.status === 'rejected' || r.status === 'refunded';
  const rows: { label: string; at?: string | null; pending?: boolean }[] = isTerminal
    ? steps
    : [...steps, { label: 'Waiting for the next update', pending: true }];

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-center gap-4 mb-10">
          <button onClick={() => navigate('/returns')} className="h-12 w-12 bg-white rounded-lg border border-[var(--border)] flex items-center justify-center shadow-sm hover:bg-[var(--secondary)] transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-3xl text-[var(--foreground)] tracking-tight">Return Details</h1>
            <p className="text-[var(--muted-foreground)] font-medium">
              Order <Link to={`/track-order/${r.order?._id}`} className="underline hover:text-[var(--accent)]">#{r.order?.orderNumber}</Link>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[var(--border)] p-8 md:p-12 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-10 pb-10 border-b border-[var(--border)]">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-2">Reason</p>
              <p className="text-lg font-bold text-[var(--foreground)]">{r.reason}</p>
              <p className="text-sm text-[var(--muted-foreground)] mt-2">Sold by {r.seller?.businessName || r.seller?.name}</p>
            </div>
            {r.isOverdue && (
              <span className="bg-[var(--destructive)]/10 text-[var(--destructive)] rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider shrink-0">
                Taking longer than usual
              </span>
            )}
          </div>

          {/* Same vertical waypoint-route device as Order Detail's
              RouteTimeline — a dot + connecting line per real stage — rather
              than the large checkmark-circle icons this page used before,
              which were the one remaining visually inconsistent surface. */}
          <div className="flex flex-col">
            {rows.map((row, i) => {
              const isLastRow = i === rows.length - 1;
              const isRejected = r.status === 'rejected' && !row.pending && isLastRow;
              return (
                <div key={i} className={`flex items-start gap-3.5 ${!isLastRow ? 'pb-6' : ''}`}>
                  <div className="flex flex-col items-center self-stretch shrink-0">
                    <span
                      className={`h-3 w-3 rounded-full shrink-0 ${
                        row.pending ? 'border-2 border-[var(--border)] bg-white' : isRejected ? 'bg-[var(--destructive)]' : 'bg-[var(--primary)]'
                      }`}
                    />
                    {!isLastRow && <span className="w-0.5 flex-1 mt-1 bg-[var(--border)]" />}
                  </div>
                  <div className={isLastRow ? '' : 'pb-2'}>
                    <p className={`text-sm font-semibold ${row.pending ? 'text-[var(--muted-foreground)]' : isRejected ? 'text-[var(--destructive)]' : 'text-[var(--foreground)]'}`}>
                      {row.label}
                    </p>
                    {row.at && (
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                        {new Date(row.at).toLocaleString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {r.status === 'rejected' && r.sellerDecision?.rejectionReason && (
            <div className="mt-10 pt-10 border-t border-[var(--border)] bg-[var(--destructive)]/5 -mx-8 md:-mx-12 -mb-8 md:-mb-12 px-8 md:px-12 py-8 rounded-b-lg">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--destructive)] mb-2 flex items-center gap-2">
                <RotateCcw className="h-4 w-4" /> Seller's reason
              </p>
              <p className="text-[var(--foreground)] font-medium">{r.sellerDecision.rejectionReason}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
