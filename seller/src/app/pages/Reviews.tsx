import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchReviews } from '../store/slices/reviewsSlice';
import { DataTable } from '../components/DataTable';
import { Badge } from '../components/ui/badge';
import { Star, AlertTriangle } from 'lucide-react';

export function Reviews() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: reviews, loading, error } = useSelector((state: RootState) => state.reviews);

  React.useEffect(() => {
    dispatch(fetchReviews());
  }, [dispatch]);

  const columns = [
    {
      key: 'productName',
      label: 'Product',
    },
    {
      key: 'customerName',
      label: 'Customer',
    },
    {
      key: 'rating',
      label: 'Rating',
      render: (rating: number) => (
        <div className="flex items-center gap-1">
          {[...Array(5)].map((_, i) => (
            <Star
              key={i}
              className={`h-4 w-4 ${
                i < rating ? 'fill-yellow-400 text-[var(--warning)]/70' : 'text-muted-foreground/60'
              }`}
            />
          ))}
          <span className="ml-1 text-sm font-medium">({rating})</span>
        </div>
      ),
    },
    {
      key: 'comment',
      label: 'Comment',
      render: (comment: string) => (
        <div className="max-w-md truncate" title={comment}>
          {comment}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (status: string) => (
        <Badge variant={status === 'approved' ? 'default' : status === 'rejected' ? 'destructive' : 'secondary'}
          className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
          {status}
        </Badge>
      ),
    },
    {
      key: 'createdAt',
      label: 'Date',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
  ];

  const approvedReviews = reviews.filter((r) => r.status === 'approved');
  const averageRating = approvedReviews.length > 0
    ? (approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length).toFixed(1)
    : '0.0';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Reviews & Ratings</h1>
        <p className="text-muted-foreground">Customer feedback on your products</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/25 bg-[var(--destructive)]/5 px-4 py-3 text-sm font-medium text-[var(--destructive)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="bg-white rounded-lg border p-6">
        <div className="flex items-center gap-6">
          <div>
            <p className="text-sm text-muted-foreground mb-1">Average Rating</p>
            <div className="flex items-center gap-2">
              <span className="text-4xl font-semibold">{averageRating}</span>
              <Star className="h-8 w-8 fill-yellow-400 text-[var(--warning)]/70" />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Approved reviews only</p>
          </div>
          <div className="border-l pl-6">
            <p className="text-sm text-muted-foreground mb-1">Total Reviews</p>
            <p className="text-4xl font-semibold">{reviews.length}</p>
          </div>
        </div>
      </div>

      <DataTable data={reviews} columns={columns} loading={loading} />
    </div>
  );
}
