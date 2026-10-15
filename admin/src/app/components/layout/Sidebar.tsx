import React from 'react';
import { Link, useLocation } from 'react-router';
import {
  LayoutDashboard,
  Layers,
  Award,
  Package,
  Users,
  ShoppingCart,
  BarChart3,
  Receipt,
  UserCheck,
  Ticket,
  Star,
  Plug,
  LayoutGrid,
  Target,
  Percent,
  Wallet,
  RotateCcw,
  MessageSquare,
  LifeBuoy,
} from 'lucide-react';

interface NavItem {
  name: string;
  path: string;
  icon: any;
}

const navItems: NavItem[] = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Categories', path: '/categories', icon: Layers },
  { name: 'Brands', path: '/brands', icon: Award },
  { name: 'Collections', path: '/collections', icon: LayoutGrid },
  { name: 'Brand Leads', path: '/brand-leads', icon: Target },
  { name: 'Products', path: '/products', icon: Package },
  { name: 'Sellers', path: '/sellers', icon: Users },
  { name: 'Orders', path: '/orders', icon: ShoppingCart },
  { name: 'Settlements', path: '/settlements', icon: Wallet },
  { name: 'Returns', path: '/returns', icon: RotateCcw },
  { name: 'Complaints', path: '/complaints', icon: MessageSquare },
  { name: 'Seller Tickets', path: '/tickets', icon: LifeBuoy },
  { name: 'Reports', path: '/reports', icon: BarChart3 },
  { name: 'Coupons', path: '/coupons', icon: Ticket },
  { name: 'Tax Settings', path: '/tax', icon: Receipt },
  { name: 'Marketplace Settings', path: '/settings', icon: Percent },
  { name: 'Users', path: '/users', icon: UserCheck },
  { name: 'Reviews', path: '/reviews', icon: Star },
  { name: 'Integrations', path: '/integrations', icon: Plug },
];

export function Sidebar() {
  const location = useLocation();

  return (
    <aside
      className="fixed left-0 top-14 bottom-0 w-64 bg-white border-r border-gray-200 z-20 transition-transform duration-200 lg:translate-x-0 -translate-x-full"
    >
      <nav className="p-4 space-y-1 overflow-y-auto h-full">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
          const Icon = item.icon;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Icon className={`h-5 w-5 ${isActive ? 'text-blue-700' : 'text-gray-500'}`} />
              <span className="font-medium text-sm">{item.name}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
