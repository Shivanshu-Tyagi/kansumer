import { configureStore } from '@reduxjs/toolkit';
import productsReducer from './slices/productsSlice';
import ordersReducer from './slices/ordersSlice';
import dashboardReducer from './slices/dashboardSlice';
import returnsReducer from './slices/refundsSlice';
import reviewsReducer from './slices/reviewsSlice';
import settingsReducer from './slices/settingsSlice';
import authReducer, { logout } from './slices/authSlice';
import { ACCESS_TOKEN_KEY, SESSION_EXPIRED_EVENT } from '../services/api';
import onboardingReducer from './slices/onboardingSlice';
import sellerBrandReducer from './slices/brandSlice';
import settlementReducer from './slices/settlementSlice';
import complaintsReducer from './slices/complaintsSlice';
import couponsReducer from './slices/couponsSlice';
import performanceReducer from './slices/performanceSlice';

export const store = configureStore({
  reducer: {
    products: productsReducer,
    orders: ordersReducer,
    dashboard: dashboardReducer,
    returns: returnsReducer,
    reviews: reviewsReducer,
    settings: settingsReducer,
    auth: authReducer,
    onboarding: onboardingReducer,
    sellerBrand: sellerBrandReducer,
    settlement: settlementReducer,
    complaints: complaintsReducer,
    coupons: couponsReducer,
    performance: performanceReducer,
  },
});

// The API layer ends the session when a refresh is rejected; another tab
// logging out (its token disappears from storage) ends it here too.
window.addEventListener(SESSION_EXPIRED_EVENT, () => store.dispatch(logout()));
window.addEventListener('storage', (e) => {
  if (e.key === ACCESS_TOKEN_KEY && !e.newValue) store.dispatch(logout());
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
