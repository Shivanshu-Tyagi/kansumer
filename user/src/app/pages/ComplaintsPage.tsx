import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchMyComplaints } from '../store/complaintsSlice';
import { MessageSquare, ArrowRight, XCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { OrderListSkeleton } from '../components/Skeletons';
import { COMPLAINT_STATUS_LABEL } from '../utils/complaintStatus';
import { progressLine } from '../utils/complaintTime';

// Same semantic tokens as OrderStatusMarker — open (waiting on someone) is
// a warning tone, escalated (our team has it) reads as active/primary, not
// alarming, resolved is success. No raw Tailwind palette colors.
const STATUS_BADGE: Record<string, string> = {
  open: 'bg-[var(--warning)]/10 text-[var(--warning)]',
  escalated: 'bg-[var(--accent-tint)] text-[var(--primary)]',
  resolved: 'bg-[var(--success)]/10 text-[var(--success)]',
};

const CATEGORY_LABEL: Record<string, string> = {
  product_quality: 'Product Quality',
  delivery_delay: 'Delivery Delay',
  wrong_item: 'Wrong Item',
  seller_unresponsive: 'Seller Unresponsive',
  other: 'Other',
};

export const ComplaintsPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { items: complaints, loading, error } = useSelector((state: RootState) => state.complaints);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    dispatch(fetchMyComplaints());
  }, [dispatch, isAuthenticated, navigate]);

  if (loading && complaints.length === 0) return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <OrderListSkeleton />
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white p-10 rounded-lg border border-[var(--border)] shadow-xl text-center max-w-md">
        <div className="h-20 w-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6 text-red-500">
          <XCircle className="h-10 w-10" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">Something went wrong</h2>
        <p className="text-[var(--muted-foreground)] mb-8 font-medium">{error}</p>
        <Button onClick={() => dispatch(fetchMyComplaints())} className="w-full h-14 rounded-lg font-bold">Try again</Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-12">
          <h1 className="font-display text-4xl text-[var(--foreground)] tracking-tight">Help</h1>
          <p className="text-[var(--muted-foreground)] mt-2 font-medium">Your conversations with sellers and our team, in one place</p>
        </div>

        {complaints.length === 0 ? (
          <div className="bg-white rounded-lg border border-[var(--border)] p-8 sm:p-20 text-center shadow-2xl shadow-[var(--accent)]/5">
            <div className="h-32 w-32 bg-[var(--secondary)] rounded-full flex items-center justify-center mx-auto mb-8 text-[var(--border)]">
              <MessageSquare className="h-16 w-16" />
            </div>
            <h2 className="text-3xl font-bold text-[var(--foreground)] mb-4">Nothing here yet</h2>
            <p className="text-[var(--muted-foreground)] mb-10 text-lg max-w-md mx-auto leading-relaxed">
              If something's wrong with an order, you can contact support directly from that order's page.
            </p>
            <Link to="/orders">
              <Button className="h-16 px-6 sm:px-10 text-lg sm:text-xl font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg shadow-xl shadow-[var(--accent)]/20">
                View My Orders
                <ArrowRight className="ml-3 h-6 w-6" />
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {complaints.map((c: any) => (
              <Link
                key={c._id}
                to={`/complaints/${c._id}`}
                className="block bg-white rounded-lg border border-[var(--border)] p-6 sm:p-8 shadow-sm hover:border-[var(--primary)]/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-1">
                      Order #{c.order?.orderNumber || String(c.order?._id || '').slice(-8).toUpperCase()}
                    </p>
                    <p className="text-lg font-bold text-[var(--foreground)]">
                      {CATEGORY_LABEL[c.category] || c.category}
                    </p>
                    <p className="text-sm text-[var(--muted-foreground)] font-medium mt-1 line-clamp-1">
                      {c.description}
                    </p>
                    <p className="text-xs font-semibold text-[var(--foreground)]/70 mt-2">{progressLine(c)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`${STATUS_BADGE[c.status] || 'bg-gray-100 text-gray-700'} rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wider`}>
                      {COMPLAINT_STATUS_LABEL[c.status]?.label || c.status}
                    </span>
                    {c.isOverdue && (
                      <span className="bg-[var(--destructive)]/10 text-[var(--destructive)] rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                        Taking longer than usual
                      </span>
                    )}
                    <ArrowRight className="h-5 w-5 text-[var(--border)]" />
                  </div>
                </div>
                {c.status === 'resolved' && c.resolution && (
                  <p className="text-sm text-[var(--success)] font-bold mt-3 line-clamp-2">{c.resolution}</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
