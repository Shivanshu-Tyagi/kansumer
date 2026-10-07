import { configureStore } from '@reduxjs/toolkit';
import authReducer, { logout } from './authSlice';
import { ACCESS_TOKEN_KEY, SESSION_EXPIRED_EVENT } from '../services/api';
import cartReducer from './cartSlice';
import productsReducer from './productsSlice';
import ordersReducer from './ordersSlice';
import wishlistReducer from './wishlistSlice';
import returnsReducer from './returnsSlice';
import complaintsReducer from './complaintsSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
    products: productsReducer,
    orders: ordersReducer,
    wishlist: wishlistReducer,
    returns: returnsReducer,
    complaints: complaintsReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
});

// The API layer ends the session when a refresh is rejected; another tab
// logging out (its token disappears from storage) ends it here too.
window.addEventListener(SESSION_EXPIRED_EVENT, () => store.dispatch(logout()));
window.addEventListener('storage', (e) => {
  if (e.key === ACCESS_TOKEN_KEY && !e.newValue) store.dispatch(logout());
});

export default store;
