import { Link } from 'react-router';
import { Home, Search } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="inline-block bg-[var(--foreground)] text-white px-3.5 py-2 rounded-xl font-bold text-sm mb-10">
          KANSUMER
        </div>
        <p className="text-sm font-semibold text-[var(--accent)] mb-3">404 error</p>
        <h1 className="text-3xl font-bold text-[var(--foreground)] mb-3">Page not found</h1>
        <p className="text-[var(--muted-foreground)] mb-10 leading-relaxed">
          The page you're looking for doesn't exist or may have been moved.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 bg-[var(--primary)] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[var(--primary-hover)] transition-colors"
          >
            <Home className="h-4 w-4" />
            Go home
          </Link>
          <Link
            to="/products"
            className="inline-flex items-center justify-center gap-2 border border-[var(--border)] text-[var(--primary-hover)] px-6 py-3 rounded-xl font-semibold hover:bg-[var(--secondary)] transition-colors"
          >
            <Search className="h-4 w-4" />
            Browse products
          </Link>
        </div>
      </div>
    </div>
  );
};
