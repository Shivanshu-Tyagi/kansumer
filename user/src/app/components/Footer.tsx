import { Link } from 'react-router';
import { VerifiedSeal } from './VerifiedSeal';

// Only real, working destinations are linked here — no placeholder social
// links or fabricated contact details. Terms, Privacy and Contact are real
// pages (see pages/LegalPages.tsx); the support address on them comes from
// the admin's Marketplace Settings and is simply omitted until it is set.
export const Footer = () => {
  return (
    <footer className="bg-[#25241f] text-[#a39d90] mt-auto">
      {/* Extra bottom clearance on mobile matches the fixed MobileTabBar's own
          height + safe-area inset (h-16 + env(safe-area-inset-bottom)) —
          without it the last footer row renders underneath the tab bar. */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12">
          <div>
            <span className="font-display text-2xl text-[#f8f6f1]">KANSUMER</span>
            <p className="text-sm leading-relaxed max-w-xs mt-4">
              A curated ledger of verified, independent brands — not an endless catalog.
            </p>
            <VerifiedSeal variant="compact" label="Every brand verified" className="mt-4 text-[#8ec9c2]" />
          </div>

          <div>
            <h3 className="text-[#f8f6f1] text-xs font-mono uppercase tracking-widest mb-4">Shop</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/products" className="hover:text-[#f8f6f1] transition-colors">All Products</Link></li>
              <li><Link to="/brands" className="hover:text-[#f8f6f1] transition-colors">Brands</Link></li>
              <li><Link to="/#collections" className="hover:text-[#f8f6f1] transition-colors">Collections</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-[#f8f6f1] text-xs font-mono uppercase tracking-widest mb-4">Your Account</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/orders" className="hover:text-[#f8f6f1] transition-colors">Orders</Link></li>
              <li><Link to="/wishlist" className="hover:text-[#f8f6f1] transition-colors">Wishlist</Link></li>
              <li><Link to="/cart" className="hover:text-[#f8f6f1] transition-colors">Cart</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-[#f8f6f1] text-xs font-mono uppercase tracking-widest mb-4">Company</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/contact" className="hover:text-[#f8f6f1] transition-colors">Contact</Link></li>
              <li><Link to="/terms" className="hover:text-[#f8f6f1] transition-colors">Terms of Service</Link></li>
              <li><Link to="/privacy" className="hover:text-[#f8f6f1] transition-colors">Privacy Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 mt-12 pt-8 text-center text-xs font-mono text-[#726d61]">
          <p>&copy; {new Date().getFullYear()} KANSUMER. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};
