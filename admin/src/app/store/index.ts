import { configureStore } from '@reduxjs/toolkit';
import dashboardReducer from './slices/dashboardSlice';
import categoryReducer from './slices/categorySlice';
import brandReducer from './slices/brandSlice';
import productReducer from './slices/productSlice';
import sellerReducer from './slices/sellerSlice';
import orderReducer from './slices/orderSlice';
import taxReducer from './slices/taxSlice';
import userReducer from './slices/userSlice';
import authReducer, { logout } from './slices/authSlice';
import { ACCESS_TOKEN_KEY, SESSION_EXPIRED_EVENT } from '../services/api';
import reportReducer from './slices/reportSlice';
import settingsReducer from './slices/settingsSlice';
import adminSettlementReducer from './slices/settlementSlice';
import adminReturnsReducer from './slices/returnsSlice';
import adminComplaintsReducer from './slices/complaintsSlice';
import collectionReducer from './slices/collectionSlice';
import brandLeadReducer from './slices/brandLeadSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    dashboard: dashboardReducer,
    category: categoryReducer,
    brand: brandReducer,
    product: productReducer,
    seller: sellerReducer,
    order: orderReducer,
    tax: taxReducer,
    user: userReducer,
    report: reportReducer,
    settings: settingsReducer,
    adminSettlement: adminSettlementReducer,
    adminReturns: adminReturnsReducer,
    adminComplaints: adminComplaintsReducer,
    collection: collectionReducer,
    brandLead: brandLeadReducer,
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
