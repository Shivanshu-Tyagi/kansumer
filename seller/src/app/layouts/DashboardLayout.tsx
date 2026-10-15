import React from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { logout } from '../store/slices/authSlice';
import { fetchOnboarding } from '../store/slices/onboardingSlice';
import { fetchMyBrand } from '../store/slices/brandSlice';
import { fetchDashboardStats } from '../store/slices/dashboardSlice';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  RefreshCw,
  MessageSquare,
  Star,
  Tag,
  BarChart3,
  Settings,
  Truck,
  Menu,
  X,
  Warehouse,
  LogOut,
  ClipboardCheck,
  Award,
  Wallet,
  MapPin,
  LifeBuoy,
  CreditCard,
} from 'lucide-react';
import { useScreenStats } from '../hooks/useScreenStats';
import { Button } from '../components/ui/button';

interface NavItem {
  path: string;
  label: string;
  icon: React.ElementType;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  { label: 'Overview', items: [{ path: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Catalog',
    items: [
      { path: '/products', label: 'Products', icon: Package },
      { path: '/inventory', label: 'Inventory', icon: Warehouse },
      { path: '/locations', label: 'Locations', icon: MapPin },
    ],
  },
  {
    label: 'Orders & Fulfillment',
    items: [
      { path: '/orders', label: 'Orders', icon: ShoppingCart },
      { path: '/shipping', label: 'Shipping', icon: Truck },
      { path: '/refunds', label: 'Refunds', icon: RefreshCw },
    ],
  },
  {
    label: 'Growth',
    items: [
      { path: '/promotions', label: 'Promotions', icon: Tag },
      { path: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Customer Care',
    items: [
      { path: '/complaints', label: 'Complaints', icon: MessageSquare },
      { path: '/reviews', label: 'Reviews', icon: Star },
      { path: '/support', label: 'Support', icon: LifeBuoy },
    ],
  },
  {
    label: 'Finance',
    items: [
      { path: '/settlement', label: 'Settlement', icon: Wallet },
      { path: '/bank-details', label: 'Bank Details', icon: CreditCard },
    ],
  },
  {
    label: 'Account',
    items: [
      { path: '/brand', label: 'Brands', icon: Award },
      { path: '/onboarding', label: 'Onboarding', icon: ClipboardCheck },
      { path: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { user } = useSelector((state: RootState) => state.auth);
  const { progress, profile, loaded: onboardingLoaded } = useSelector((state: RootState) => state.onboarding);
  const { brands, loaded: brandLoaded } = useSelector((state: RootState) => state.sellerBrand);
  const { stats } = useSelector((state: RootState) => state.dashboard);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  // Tickets waiting on this seller's reply: an ambient signal like the Complaints badge
  const ticketStats = useScreenStats<{ awaitingSeller: number }>('seller', 'tickets', location.pathname);

  // Load onboarding + brand + dashboard stats once so the sidebar badges /
  // dashboard banner have data. Stats power the Complaints/Refunds nav
  // badges below — before this, "needs your attention" counts only showed
  // up on the Dashboard page itself (NextActions), so a seller who landed
  // anywhere else in the app had no ambient signal something was waiting.
  React.useEffect(() => {
    if (!onboardingLoaded) dispatch(fetchOnboarding());
    if (!brandLoaded) dispatch(fetchMyBrand());
    if (!stats) dispatch(fetchDashboardStats());
  }, [dispatch, onboardingLoaded, brandLoaded, stats]);

  const onboardingPercent = progress?.percent ?? profile?.onboarding?.completionPercent ?? 0;
  const onboardingStatus = profile?.onboarding?.status || 'draft';
  const onboardingBadge =
    onboardingStatus === 'approved'
      ? { text: 'Verified', cls: 'bg-[var(--success)]/10 text-[var(--success)]' }
      : onboardingStatus === 'submitted' || onboardingStatus === 'under_review'
        ? { text: 'In review', cls: 'bg-[var(--info)]/10 text-[var(--info)]' }
        : onboardingStatus === 'rejected'
          ? { text: 'Action needed', cls: 'bg-[var(--destructive)]/10 text-[var(--destructive)]' }
          : { text: `${onboardingPercent}%`, cls: onboardingPercent >= 100 ? 'bg-[var(--success)]/10 text-[var(--success)]' : 'bg-[var(--warning)]/10 text-[var(--warning)]' };

  // One badge for all brands: set up → rejected → in review → verified
  const verifiedBrands = brands.filter((b) => b.verificationStatus === 'verified').length;
  const brandBadge = brands.length === 0
    ? { text: 'Get started', cls: 'bg-[var(--warning)]/10 text-[var(--warning)]' }
    : brands.some((b) => b.verificationStatus === 'rejected')
      ? { text: 'Action needed', cls: 'bg-[var(--destructive)]/10 text-[var(--destructive)]' }
      : verifiedBrands === brands.length
        ? { text: brands.length > 1 ? `${verifiedBrands} verified` : 'Verified', cls: 'bg-[var(--success)]/10 text-[var(--success)]' }
        : brands.every((b) => b.verificationStatus === 'draft')
          ? { text: 'Finish setup', cls: 'bg-[var(--warning)]/10 text-[var(--warning)]' }
          : { text: verifiedBrands > 0 ? `${verifiedBrands}/${brands.length} verified` : 'In review', cls: 'bg-[var(--info)]/10 text-[var(--info)]' };

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Top Navigation */}
      <div className="bg-card border-b border-border fixed top-0 left-0 right-0 z-30">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden"
            >
              {sidebarOpen ? <X /> : <Menu />}
            </Button>
            <h1 className="text-lg font-semibold text-foreground tracking-tight">
              KANSUMER <span className="font-normal text-muted-foreground">Console</span>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-foreground">{user?.name || 'Seller'}</p>
              <p className="text-xs text-muted-foreground">{user?.email || ''}</p>
            </div>
            <div className="h-9 w-9 rounded-full bg-[var(--accent)] flex items-center justify-center text-white text-sm font-semibold">
              {user?.name?.charAt(0).toUpperCase() || 'S'}
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Logout">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-14 bottom-0 w-64 bg-sidebar border-r border-sidebar-border z-20 overflow-y-auto transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <nav className="p-3 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-tint)] text-[var(--accent)] font-medium'
                          : 'text-foreground/80 hover:bg-secondary'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                      {item.path === '/onboarding' && onboardingLoaded && (
                        <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${onboardingBadge.cls}`}>
                          {onboardingBadge.text}
                        </span>
                      )}
                      {item.path === '/brand' && brandLoaded && (
                        <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${brandBadge.cls}`}>
                          {brandBadge.text}
                        </span>
                      )}
                      {item.path === '/complaints' && !!stats?.openComplaintsCount && (
                        <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[var(--warning)]/10 text-[var(--warning)]">
                          {stats.openComplaintsCount}
                        </span>
                      )}
                      {item.path === '/support' && !!ticketStats?.awaitingSeller && (
                        <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[var(--warning)]/10 text-[var(--warning)]">
                          {ticketStats.awaitingSeller}
                        </span>
                      )}
                      {item.path === '/refunds' && !!stats?.pendingReturnsCount && (
                        <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[var(--warning)]/10 text-[var(--warning)]">
                          {stats.pendingReturnsCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="lg:ml-64 mt-14 p-6">
        <Outlet />
      </main>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
