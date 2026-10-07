import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Outlet } from 'react-router';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { MobileTabBar } from './MobileTabBar';
import { SearchOverlay } from './SearchOverlay';
import { fetchWishlist } from '../store/wishlistSlice';

export const Layout = () => {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Fetched once here (rather than per-page) so the saved/not-saved heart
  // state is already known everywhere a product is shown.
  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchWishlist());
    }
  }, [dispatch, isAuthenticated]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)]">
      <Navbar onSearchOpen={() => setIsSearchOpen(true)} />
      <main className="flex-1 pb-16 md:pb-0">
        <Outlet />
      </main>
      <Footer />
      <MobileTabBar />
      <SearchOverlay open={isSearchOpen} onOpenChange={setIsSearchOpen} />
    </div>
  );
};
