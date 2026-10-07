import { Link, useLocation } from 'react-router';
import { Home, Grid2x2, Package, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

// Account-related paths the bottom tab bar's "Account" tab should read as
// active for — wishlist/cart/search stay reachable from the Navbar's own
// icons (visible in the header on every screen size), not from here: this
// bar is reserved for the four genuinely primary destinations
// (Home/Shop/Orders/Account) per real mobile self-service UX practice —
// tracking/returns/reordering shouldn't be hidden behind a menu, but a
// thumb-reachable bar also shouldn't be diluted past four slots.
const ACCOUNT_PATHS = ['/account', '/profile', '/returns', '/complaints'];
const ORDERS_PATHS = ['/orders', '/track-order'];

/**
 * Thumb-reachable bottom tab bar for small screens — the mobile experience
 * previously relied entirely on a ported desktop hamburger menu with no
 * persistent action bar. Hidden on md+ where the full Navbar already
 * covers these actions.
 */
export const MobileTabBar = () => {
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  const isActive = (path: string) => location.pathname === path;
  const isOrdersActive = ORDERS_PATHS.some((p) => location.pathname.startsWith(p));
  const isAccountActive = ACCOUNT_PATHS.some((p) => location.pathname.startsWith(p));

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--card)]/95 backdrop-blur-sm border-t border-[var(--border)] pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary"
    >
      <div className="grid grid-cols-4 h-16">
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${isActive('/') ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'}`}
        >
          <Home className="h-5 w-5" />
          Home
        </Link>
        <Link
          to="/products"
          className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${isActive('/products') ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'}`}
        >
          <Grid2x2 className="h-5 w-5" />
          Shop
        </Link>
        <Link
          to={isAuthenticated ? '/orders' : '/login'}
          className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${isOrdersActive ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'}`}
        >
          <Package className="h-5 w-5" />
          Orders
        </Link>
        <Link
          to={isAuthenticated ? '/account' : '/login'}
          className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${isAccountActive ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'}`}
        >
          <User className="h-5 w-5" />
          Account
        </Link>
      </div>
    </nav>
  );
};
