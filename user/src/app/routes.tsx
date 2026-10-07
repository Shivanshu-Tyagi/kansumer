import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ProductListingPage } from './pages/ProductListingPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { BrandsPage } from './pages/BrandsPage';
import { BrandStorefrontPage } from './pages/BrandStorefrontPage';
import { CartPage } from './pages/CartPage';
import { WishlistPage } from './pages/WishlistPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ProfilePage } from './pages/ProfilePage';
import { AccountHomePage } from './pages/AccountHomePage';
import { OrderHistoryPage } from './pages/OrderHistoryPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { ReturnDetailsPage } from './pages/ReturnDetailsPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { ComplaintDetailsPage } from './pages/ComplaintDetailsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { TermsPage, PrivacyPage, ContactPage } from './pages/LegalPages';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: HomePage },
      { path: 'products', Component: ProductListingPage },
      { path: 'product/:id', Component: ProductDetailsPage },
      { path: 'brands', Component: BrandsPage },
      { path: 'brands/:slug', Component: BrandStorefrontPage },
      { path: 'cart', Component: CartPage },
      { path: 'wishlist', Component: WishlistPage },
      { path: 'checkout', Component: CheckoutPage },
      { path: 'profile', Component: ProfilePage },
      { path: 'account', Component: AccountHomePage },
      { path: 'orders', Component: OrderHistoryPage },
      { path: 'orders/:orderId', Component: OrderTrackingPage },
      { path: 'track-order/:orderId', Component: OrderTrackingPage },
      { path: 'order-success/:orderId', Component: OrderSuccessPage },
      { path: 'returns', Component: ReturnsPage },
      { path: 'returns/:id', Component: ReturnDetailsPage },
      { path: 'complaints', Component: ComplaintsPage },
      { path: 'complaints/:id', Component: ComplaintDetailsPage },
      { path: 'terms', Component: TermsPage },
      { path: 'privacy', Component: PrivacyPage },
      { path: 'contact', Component: ContactPage },
    ],
  },
  {
    path: '/login',
    Component: LoginPage,
  },
  {
    path: '/signup',
    Component: SignupPage,
  },
  {
    path: '/verify-email',
    Component: VerifyEmailPage,
  },
  {
    path: '/forgot-password',
    Component: ForgotPasswordPage,
  },
  {
    path: '*',
    Component: NotFoundPage,
  },
]);
