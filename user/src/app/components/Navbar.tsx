import { Link, useNavigate } from 'react-router';
import { useSelector } from 'react-redux';
import { ShoppingBag, Heart, User, Search, Menu, LogOut, Package, ChevronDown, MapPin, RotateCcw, MessageSquare, LayoutGrid } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useState } from 'react';
import { MegaMenu } from './MegaMenu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

interface NavbarProps {
  onSearchOpen: () => void;
}

export const Navbar = ({ onSearchOpen }: NavbarProps) => {
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const { itemCount } = useCart();
  const wishlistCount = useSelector((state: any) => state.wishlist.items.length);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
    setIsMenuOpen(false);
  };

  return (
    <nav className="bg-[var(--background)]/95 backdrop-blur-sm border-b border-[var(--border)] sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4 h-18 md:h-20">
          {/* Logo */}
          <Link to="/" className="flex items-center shrink-0">
            <span className="font-display text-2xl tracking-tight text-[var(--foreground)]">KANSUMER</span>
          </Link>

          {/* Desktop Nav — Orders gets its own top-level slot rather than
              staying buried in the Account dropdown: self-service order
              tracking is the single highest-frequency reason a customer
              opens this app post-purchase (Baymard's Accounts & Self-Service
              research), so it shouldn't take two clicks to reach. */}
          <div className="hidden lg:flex items-center gap-1 shrink-0">
            <MegaMenu />
            <Link
              to="/brands"
              className="px-3.5 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:text-[var(--foreground)] rounded-md hover:bg-[var(--secondary)] transition-colors"
            >
              Brands
            </Link>
            <Link
              to="/#collections"
              className="px-3.5 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:text-[var(--foreground)] rounded-md hover:bg-[var(--secondary)] transition-colors"
            >
              Collections
            </Link>
            {isAuthenticated && (
              <Link
                to="/orders"
                className="px-3.5 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:text-[var(--foreground)] rounded-md hover:bg-[var(--secondary)] transition-colors"
              >
                Orders
              </Link>
            )}
          </div>

          {/* Search trigger — Desktop */}
          <button
            onClick={onSearchOpen}
            className="hidden md:flex flex-1 max-w-md ml-auto items-center gap-2.5 h-10 px-3.5 text-sm text-[var(--muted-foreground)] bg-[var(--secondary)] rounded-md border border-transparent hover:border-[var(--border)] transition-colors"
          >
            <Search className="h-4 w-4 shrink-0" />
            Search products, brands...
          </button>

          {/* Right icons */}
          <div className="hidden md:flex items-center gap-1 shrink-0">
            {isAuthenticated && (
              <Link
                to="/wishlist"
                aria-label={`Wishlist${wishlistCount > 0 ? `, ${wishlistCount} items` : ''}`}
                className="relative h-10 w-10 flex items-center justify-center text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md transition-colors"
              >
                <Heart className="h-5 w-5" />
                {wishlistCount > 0 && (
                  <span className="absolute top-1 right-1 bg-[var(--accent)] text-white text-[10px] font-bold rounded-full h-4 w-4 flex items-center justify-center">
                    {wishlistCount > 9 ? '9+' : wishlistCount}
                  </span>
                )}
              </Link>
            )}

            <Link
              to="/cart"
              aria-label={`Cart${itemCount > 0 ? `, ${itemCount} items` : ''}`}
              className="relative h-10 w-10 flex items-center justify-center text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md transition-colors"
            >
              <ShoppingBag className="h-5 w-5" />
              {itemCount > 0 && (
                <span className="absolute top-1 right-1 bg-[var(--accent)] text-white text-[10px] font-bold rounded-full h-4 w-4 flex items-center justify-center">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 h-10 pl-2 pr-3 ml-1 rounded-md border border-[var(--border)] hover:bg-[var(--secondary)] transition-colors">
                    <div className="h-6 w-6 rounded-full bg-[var(--foreground)] text-[var(--background)] flex items-center justify-center text-[11px] font-bold shrink-0">
                      {(user?.name || 'A').charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm font-medium text-[var(--foreground)]/80 max-w-24 truncate">{user?.name || 'Account'}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => navigate('/account')} className="gap-2 font-semibold">
                    <LayoutGrid className="h-4 w-4" /> Overview
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-widest text-[var(--muted-foreground)]">Orders &amp; Requests</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => navigate('/orders')} className="gap-2">
                    <Package className="h-4 w-4" /> Orders
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/returns')} className="gap-2">
                    <RotateCcw className="h-4 w-4" /> Returns
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/complaints')} className="gap-2">
                    <MessageSquare className="h-4 w-4" /> Help
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-widest text-[var(--muted-foreground)]">Account</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => navigate('/profile')} className="gap-2">
                    <User className="h-4 w-4" /> Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/profile?tab=addresses')} className="gap-2">
                    <MapPin className="h-4 w-4" /> Addresses
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="gap-2 text-[var(--destructive)] focus:text-[var(--destructive)]">
                    <LogOut className="h-4 w-4" /> Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex items-center gap-2 ml-1">
                <Link
                  to="/login"
                  className="px-3.5 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:text-[var(--foreground)] rounded-md hover:bg-[var(--secondary)] transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="px-4 py-2 text-sm font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] rounded-md hover:bg-[var(--primary)]/90 transition-colors"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>

          {/* Mobile: search + menu (cart/wishlist/home/shop live in the bottom tab bar) */}
          <div className="flex md:hidden items-center gap-1 ml-auto shrink-0">
            <button
              onClick={onSearchOpen}
              aria-label="Search"
              className="h-10 w-10 flex items-center justify-center text-[var(--foreground)] rounded-md"
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              onClick={() => setIsMenuOpen(true)}
              aria-label="Open menu"
              className="h-10 w-10 flex items-center justify-center text-[var(--foreground)] rounded-md"
            >
              <Menu className="h-5.5 w-5.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu — secondary items not covered by the bottom tab bar */}
      <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <SheetContent side="right" className="w-[85%] p-0 bg-[var(--background)]">
          <SheetHeader className="border-b border-[var(--border)] p-4">
            <SheetTitle className="text-left font-display text-xl">Menu</SheetTitle>
          </SheetHeader>

          <div className="flex flex-col gap-6 p-4 overflow-y-auto">
            <div className="flex flex-col gap-1">
              <Link
                to="/products"
                onClick={() => setIsMenuOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md"
              >
                Shop
              </Link>
              <Link
                to="/brands"
                onClick={() => setIsMenuOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md"
              >
                Brands
              </Link>
              <Link
                to="/#collections"
                onClick={() => setIsMenuOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md"
              >
                Collections
              </Link>
            </div>

            <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-1">
              {isAuthenticated ? (
                <>
                  <div className="flex items-center gap-3 px-3 py-2 mb-1">
                    <div className="h-9 w-9 rounded-full bg-[var(--foreground)] text-[var(--background)] flex items-center justify-center text-sm font-bold shrink-0">
                      {(user?.name || 'A').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--foreground)] truncate">{user?.name || 'Account'}</p>
                      <p className="text-xs text-[var(--muted-foreground)] truncate">{user?.email}</p>
                    </div>
                  </div>
                  <Link
                    to="/account"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-semibold text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <LayoutGrid className="h-4 w-4" /> Overview
                  </Link>
                  <p className="px-3 pt-1 pb-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--muted-foreground)]">Orders &amp; Requests</p>
                  <Link
                    to="/orders"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <Package className="h-4 w-4" /> Orders
                  </Link>
                  <Link
                    to="/returns"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <RotateCcw className="h-4 w-4" /> Returns
                  </Link>
                  <Link
                    to="/complaints"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <MessageSquare className="h-4 w-4" /> Help
                  </Link>
                  <p className="px-3 pt-3 pb-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--muted-foreground)] border-t border-[var(--border)] mt-2">Account</p>
                  <Link
                    to="/profile"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <User className="h-4 w-4" /> Profile
                  </Link>
                  <Link
                    to="/profile?tab=addresses"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2"
                  >
                    <MapPin className="h-4 w-4" /> Addresses
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="px-3 py-2.5 text-[15px] font-medium text-[var(--destructive)] hover:bg-[var(--secondary)] rounded-md flex items-center gap-2 text-left"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    to="/login"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-4 py-2.5 text-center text-[15px] font-medium text-[var(--foreground)] border border-[var(--border)] rounded-md hover:bg-[var(--secondary)]"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setIsMenuOpen(false)}
                    className="px-4 py-2.5 text-center text-[15px] font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] rounded-md hover:bg-[var(--primary)]/90"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
};
