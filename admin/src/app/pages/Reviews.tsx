import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchReviews, updateReviewStatusThunk } from '../store/slices/userSlice';
import { CheckCircle2, XCircle, Star, MessageSquare, Loader2, User, Package, Calendar, AlertTriangle } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';

export function Reviews() {
  const dispatch = useDispatch<AppDispatch>();
  const { reviews, reviewsLoading: loading, reviewsError: error } = useSelector((state: RootState) => state.user);

  useEffect(() => {
    dispatch(fetchReviews());
  }, [dispatch]);

  const handleStatusUpdate = async (id: string, status: string) => {
    try {
      await dispatch(updateReviewStatusThunk({ id, status })).unwrap();
      toast.success(`Review ${status}`);
    } catch (err: any) {
      toast.error(err || 'Failed to update review status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Product Reviews</h1>
          <p className="text-sm text-gray-500 mt-1">Moderate customer feedback and ratings.</p>
        </div>
        {loading && (
          <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
            <Loader2 className="h-4 w-4 animate-spin" />
            Moderating...
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {reviews.map((review) => (
          <Card key={review._id} className="border-gray-200 shadow-sm hover:shadow-md transition-all overflow-hidden">
            <CardContent className="p-6">
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 border border-gray-200">
                      <User className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{review.user?.name || 'Anonymous'}</p>
                    <p className="text-xs text-gray-500">{review.user?.email}</p>
                  </div>
                </div>
                <Badge variant={
                  review.status === 'approved' ? 'default' : 
                  review.status === 'rejected' ? 'destructive' : 'secondary'
                } className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  {review.status}
                </Badge>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <Package className="h-4 w-4 text-gray-400" />
                  <p className="text-sm font-medium text-gray-700 truncate">{review.product?.title}</p>
                </div>

                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200 fill-gray-200'}`}
                    />
                  ))}
                  <span className="ml-2 text-sm font-semibold text-gray-900">{review.rating}.0</span>
                </div>

                <div className="bg-blue-50/30 rounded-xl p-4 border border-blue-50/50">
                    <p className="text-gray-600 text-sm leading-relaxed italic">"{review.comment}"</p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                    <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(review.createdAt).toLocaleDateString()}
                    </div>
                    
                    {review.status === 'pending' && (
                      <div className="flex gap-2">
                        <Button
                            onClick={() => handleStatusUpdate(review._id, 'approved')}
                            variant="outline"
                            size="sm"
                            className="text-green-600 border-green-200 bg-green-50 hover:bg-green-100 h-8 text-xs font-semibold"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            Approve
                        </Button>
                        <Button
                            onClick={() => handleStatusUpdate(review._id, 'rejected')}
                            variant="outline"
                            size="sm"
                            className="text-red-600 border-red-200 bg-red-50 hover:bg-red-100 h-8 text-xs font-semibold"
                        >
                            <XCircle className="h-3.5 w-3.5 mr-1.5" />
                            Reject
                        </Button>
                      </div>
                    )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {reviews.length === 0 && !loading && (
          <Card className="col-span-full border-dashed border-2 border-gray-200 bg-transparent">
            <CardContent className="py-20 flex flex-col items-center justify-center text-center">
              <div className="h-16 w-16 rounded-full bg-gray-50 flex items-center justify-center text-gray-300 mb-4">
                  <MessageSquare className="h-8 w-8" />
              </div>
              <p className="text-gray-500 font-medium">No reviews found for moderation.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
