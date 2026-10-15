import { createBrowserRouter } from 'react-router';
import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { Categories } from './pages/Categories';
import { Brands } from './pages/Brands';
import { Collections } from './pages/Collections';
import { Coupons } from './pages/Coupons';
import { BrandLeads } from './pages/BrandLeads';
import { BrandLeadDetails } from './pages/BrandLeadDetails';
import { Products } from './pages/Products';
import { Sellers } from './pages/Sellers';
import { Orders } from './pages/Orders';
import { Reports } from './pages/Reports';
import { TaxSettings } from './pages/TaxSettings';
import { Users } from './pages/Users';
import { UserDetails } from './pages/UserDetails';
import { ProductDetails } from './pages/ProductDetails';
import { Reviews } from './pages/Reviews';
import { Profile } from './pages/Profile';
import { Login } from './pages/Login';
import { Integrations } from './pages/Integrations';
import { MarketplaceSettings } from './pages/MarketplaceSettings';
import { Settlements } from './pages/Settlements';
import { Returns } from './pages/Returns';
import { Complaints } from './pages/Complaints';
import { Tickets } from './pages/Tickets';

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: Login,
  },
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'categories', Component: Categories },
      { path: 'brands', Component: Brands },
      { path: 'collections', Component: Collections },
      { path: 'coupons', Component: Coupons },
      { path: 'brand-leads', Component: BrandLeads },
      { path: 'brand-leads/:id', Component: BrandLeadDetails },
      { path: 'products', Component: Products },
      { path: 'products/:id', Component: ProductDetails },
      { path: 'sellers', Component: Sellers },
      { path: 'orders', Component: Orders },
      { path: 'reports', Component: Reports },
      { path: 'tax', Component: TaxSettings },
      { path: 'users', Component: Users },
      { path: 'users/:id', Component: UserDetails },
      { path: 'reviews', Component: Reviews },
      { path: 'profile', Component: Profile },
      { path: 'integrations', Component: Integrations },
      { path: 'settings', Component: MarketplaceSettings },
      { path: 'settlements', Component: Settlements },
      { path: 'returns', Component: Returns },
      { path: 'complaints', Component: Complaints },
      { path: 'tickets', Component: Tickets },
    ],
  },
]);
