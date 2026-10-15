import { useEffect } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from './store';
import { fetchProfile } from './store/slices/authSlice';
import { DashboardLayout } from './layouts/DashboardLayout';
import { Dashboard } from './pages/Dashboard';
import { Products } from './pages/Products';
import { AddProduct } from './pages/AddProduct';
import { Inventory } from './pages/Inventory';
import { Orders } from './pages/Orders';
import { OrderDetails } from './pages/OrderDetails';
import { Refunds } from './pages/Refunds';
import { Complaints } from './pages/Complaints';
import { Support } from './pages/Support';
import { BrandEditor } from './pages/BrandEditor';
import { Reviews } from './pages/Reviews';
import { Promotions } from './pages/Promotions';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import { BankDetails } from './pages/BankDetails';
import { Shipping } from './pages/Shipping';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { VerifyEmail } from './pages/VerifyEmail';
import { ForgotPassword } from './pages/ForgotPassword';
import { Onboarding } from './pages/Onboarding';
import { BrandProfile } from './pages/BrandProfile';
import { Settlement } from './pages/Settlement';
import { Locations } from './pages/Locations';

/**
 * Guards the dashboard. A stored token is not enough: the account is verified
 * against the API and must have the seller role, otherwise the session is
 * discarded and the visitor is sent back to the login page.
 */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated, verified, loading, user } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isAuthenticated && !verified && !loading) {
      dispatch(fetchProfile());
    }
  }, [isAuthenticated, verified, loading, dispatch]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!verified || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (user.role !== 'seller') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <PublicRoute>
        <Login />
      </PublicRoute>
    ),
  },
  {
    path: '/register',
    element: (
      <PublicRoute>
        <Register />
      </PublicRoute>
    ),
  },
  {
    path: '/verify-email',
    element: (
      <PublicRoute>
        <VerifyEmail />
      </PublicRoute>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <PublicRoute>
        <ForgotPassword />
      </PublicRoute>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <DashboardLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, Component: Dashboard },
      { path: 'onboarding', Component: Onboarding },
      { path: 'brand', Component: BrandProfile },
      { path: 'brand/new', Component: BrandEditor },
      { path: 'brand/:id', Component: BrandEditor },
      { path: 'products', Component: Products },
      { path: 'products/add', Component: AddProduct },
      { path: 'products/edit/:id', Component: AddProduct },
      { path: 'inventory', Component: Inventory },
      { path: 'locations', Component: Locations },
      { path: 'orders', Component: Orders },
      { path: 'orders/:id', Component: OrderDetails },
      { path: 'settlement', Component: Settlement },
      { path: 'bank-details', Component: BankDetails },
      { path: 'refunds', Component: Refunds },
      { path: 'complaints', Component: Complaints },
      { path: 'support', Component: Support },
      { path: 'reviews', Component: Reviews },
      { path: 'promotions', Component: Promotions },
      { path: 'reports', Component: Reports },
      { path: 'settings', Component: Settings },
      { path: 'shipping', Component: Shipping },
    ],
  },
]);
