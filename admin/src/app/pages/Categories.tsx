import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchCategories } from '../store/slices/categorySlice';
import { Layers, Loader2, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';

export function Categories() {
  const dispatch = useDispatch<AppDispatch>();
  const { categories, loading, error } = useSelector((state: RootState) => state.category);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Categories</h1>
        <p className="text-sm text-gray-500 mt-1">
          The marketplace's category taxonomy, with how many products currently sit in each. The taxonomy
          itself is defined in code (it drives the storefront filters and the seller product form), so it
          can't be edited from here.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <Card className="border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600" />
              Category List ({categories.length})
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-gray-100">
            {categories.map((category) => {
              const isOpen = expanded === category.category;
              return (
                <div key={category.category}>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : category.category)}
                    className="w-full p-4 sm:px-6 flex items-center justify-between text-left hover:bg-gray-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {isOpen ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
                      <div>
                        <p className="font-semibold text-gray-900">{category.category}</p>
                        <p className="text-xs text-gray-500">{category.subcategories.length} subcategories</p>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-gray-700">
                      {category.productCount} product{category.productCount === 1 ? '' : 's'}
                    </span>
                  </button>
                  {isOpen && (
                    <ul className="bg-gray-50/40 px-6 sm:px-14 py-3 space-y-1.5">
                      {category.subcategories.map((sub) => (
                        <li key={sub.name} className="flex items-center justify-between text-sm">
                          <span className="text-gray-700">{sub.name}</span>
                          <span className="text-gray-500">{sub.productCount}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {categories.length === 0 && !loading && !error && (
              <div className="p-12 text-center">
                <Layers className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-medium">No categories found</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
