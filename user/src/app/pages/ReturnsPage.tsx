import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchMyReturns } from '../store/returnsSlice';
import { RotateCcw, ArrowRight, XCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { OrderListSkeleton } from '../components/Skeletons';
import { RETURN_STATUS_LABEL } from '../utils/returnStatus';

const STATUS_BADGE: Record<string, string> = {
  requested: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  pickup_scheduled: 'bg-indigo-100 text-indigo-700',
  picked_up: 'bg-indigo-100 text-indigo-700',
  in_transit: 'bg-indigo-100 text-indigo-700',
  received: 'bg-purple-100 text-purple-700',
  refunded: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

export const ReturnsPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { items: returns, loading, error } = useSelector((state: RootState) => state.returns);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    dispatch(fetchMyReturns());
  }, [dispatch, isAuthenticated, navigate]);

  if (loading && returns.length === 0) return (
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
        <Button onClick={() => dispatch(fetchMyReturns())} className="w-full h-14 rounded-lg font-bold">Try again</Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-12">
          <h1 className="font-display text-4xl text-[var(--foreground)] tracking-tight">My Returns</h1>
          <p className="text-[var(--muted-foreground)] mt-2 font-medium">Track the status of items you've requested to return</p>
        </div>

        {returns.length === 0 ? (
          <div className="bg-white rounded-lg border border-[var(--border)] p-8 sm:p-20 text-center shadow-2xl shadow-[var(--accent)]/5">
            <div className="h-32 w-32 bg-[var(--secondary)] rounded-full flex items-center justify-center mx-auto mb-8 text-[var(--border)]">
              <RotateCcw className="h-16 w-16" />
            </div>
            <h2 className="text-3xl font-bold text-[var(--foreground)] mb-4">No return requests yet</h2>
            <p className="text-[var(--muted-foreground)] mb-10 text-lg max-w-md mx-auto leading-relaxed">
              If something isn't right with a delivered order, you can request a return from your order history.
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
            {returns.map((r: any) => (
              <Link
                key={r._id}
                to={`/returns/${r._id}`}
                className="block bg-white rounded-lg border border-[var(--border)] p-8 shadow-sm hover:shadow-xl hover:shadow-sm transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-1">
                      Order #{r.order?.orderNumber || String(r.order?._id || '').slice(-8).toUpperCase()}
                    </p>
                    <p className="text-lg font-bold text-[var(--foreground)]">
                      {r.sellerOrder?.items?.map((it: any) => it.productTitle).join(', ') || 'Item(s)'}
                    </p>
                    <p className="text-sm text-[var(--muted-foreground)] font-medium mt-1">
                      {r.seller?.businessName || r.seller?.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`${STATUS_BADGE[r.status] || 'bg-gray-100 text-gray-700'} rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wider`}>
                      {RETURN_STATUS_LABEL[r.status]?.label || r.status.replace(/_/g, ' ')}
                    </span>
                    {r.isOverdue && (
                      <span className="bg-red-100 text-red-700 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                        Taking longer than usual
                      </span>
                    )}
                    <ArrowRight className="h-5 w-5 text-[var(--border)]" />
                  </div>
                </div>
                {r.status === 'rejected' && r.sellerDecision?.rejectionReason && (
                  <p className="text-sm text-red-600 font-medium mt-4">Rejected: {r.sellerDecision.rejectionReason}</p>
                )}
                {r.status === 'refunded' && (
                  <p className="text-sm text-green-700 font-bold mt-4">Refunded ₹{(r.refundAmount || 0).toLocaleString()}</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
