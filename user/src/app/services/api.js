import axios from 'axios';

// Base API URL - can be configured via environment variables
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ---- Session tokens: silent refresh -------------------------------------
// Access tokens are short-lived (15 min). Rather than logging the user out
// when one expires, we exchange the long-lived refresh token for a new pair —
// proactively (just before a request goes out with a token about to expire)
// and reactively (a 401 triggers one refresh + one retry). Concurrent
// requests share a single refresh call. Only a *rejected* refresh token ends
// the session; a network blip or server error does not.
export const ACCESS_TOKEN_KEY = 'token';
export const REFRESH_TOKEN_KEY = 'refresh_token';
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';
const EXPIRY_SKEW_MS = 30_000;

// Endpoints that never carry a session (a 401 here means bad credentials, not
// an expired session) — no token attached, no refresh attempted
const PUBLIC_AUTH_PATH =
  /\/auth\/(login|register|admin\/login|seller\/login|seller\/register|verify-email|seller\/verify-email|resend-otp|forgot-password|verify-reset-otp|reset-password|refresh)$/;

export const saveTokens = ({ token, refreshToken }) => {
  if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
};

export const clearTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

const tokenExpiryMs = (jwt) => {
  try {
    const payload = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

const endSession = () => {
  const hadSession = !!(localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(REFRESH_TOKEN_KEY));
  clearTokens();
  // The app's store listens for this and logs out (route guards then redirect)
  if (hadSession) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};

let refreshInFlight = null;

export const refreshAccessToken = () => {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return Promise.resolve(null);
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(`${api.defaults.baseURL}/auth/refresh`, { refreshToken }, { timeout: 10000 })
      .then((res) => {
        const data = res.data.data || res.data;
        saveTokens({ token: data.token, refreshToken: data.refreshToken });
        return data.token;
      })
      .catch((err) => {
        // Only a definitive rejection ends the session
        if (err.response && (err.response.status === 401 || err.response.status === 403)) endSession();
        return null;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
};

api.interceptors.request.use(
  async (config) => {
    if (PUBLIC_AUTH_PATH.test(config.url || '')) return config;
    let token = localStorage.getItem(ACCESS_TOKEN_KEY);
    const expiresAt = token ? tokenExpiryMs(token) : null;
    if (expiresAt && expiresAt - Date.now() < EXPIRY_SKEW_MS && localStorage.getItem(REFRESH_TOKEN_KEY)) {
      token = (await refreshAccessToken()) || localStorage.getItem(ACCESS_TOKEN_KEY);
    }
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    if (response?.status === 401 && config && !config._retry && !PUBLIC_AUTH_PATH.test(config.url || '')) {
      config._retry = true;
      const current = localStorage.getItem(ACCESS_TOKEN_KEY);
      // Another tab may already have refreshed — just retry with its token
      if (current && config.headers.Authorization !== `Bearer ${current}`) {
        config.headers.Authorization = `Bearer ${current}`;
        return api(config);
      }
      const token = await refreshAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        return api(config);
      }
      // A session with no way to renew itself is over (guests have no token: untouched)
      if (current && !localStorage.getItem(REFRESH_TOKEN_KEY)) endSession();
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  signup: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  getProfile: () => api.get('/auth/profile'),
  updateProfile: (data) => api.put('/auth/profile', data),
  changePassword: (currentPassword, newPassword) => api.put('/auth/password', { currentPassword, newPassword }),
  // Email verification (OTP)
  verifyEmail: (email, otp) => api.post('/auth/verify-email', { email, otp }),
  resendOtp: (email) => api.post('/auth/resend-otp', { email }),
  // Forgot / reset password
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  verifyResetOtp: (email, otp) => api.post('/auth/verify-reset-otp', { email, otp }),
  resetPassword: (resetToken, password, confirmPassword) =>
    api.post('/auth/reset-password', { resetToken, password, confirmPassword }),
  // Saved address book
  getAddresses: () => api.get('/auth/addresses'),
  addAddress: (address) => api.post('/auth/addresses', address),
  updateAddress: (addressId, address) => api.put(`/auth/addresses/${addressId}`, address),
  deleteAddress: (addressId) => api.delete(`/auth/addresses/${addressId}`),
  setDefaultAddress: (addressId) => api.patch(`/auth/addresses/${addressId}/default`),
};

// Search API — lightweight autosuggest for the search overlay (real matches
// only, capped short lists; see backend/routes/search.js)
export const searchAPI = {
  suggest: (q) => api.get('/search/suggest', { params: { q } }),
};

// Public storefront settings (currently just the support contact)
export const publicSettingsAPI = {
  get: () => api.get('/settings/public'),
};

// Products API
export const productsAPI = {
  getAll: (params) => api.get('/products', { params }),
  getById: (id) => api.get(`/products/${id}`),
  getByCategory: (category, params) => api.get(`/products/category/${category}`, { params }),
  getFacets: (params) => api.get('/products/facets', { params }),
  getCategories: () => api.get('/products/categories'),
  getBrands: () => api.get('/products/brands'),
  getFeatured: () => api.get('/products/featured'),
  getNewArrivals: () => api.get('/products/new-arrivals'),
};

// Brands API — the verified brand directory (and, once curated, the subset
// flagged isCurated) and individual storefront pages
export const brandsAPI = {
  getAll: () => api.get('/brands'),
  getBySlug: (slug) => api.get(`/brands/${slug}`),
  getSpotlight: () => api.get('/brands/spotlight'),
};

// Collections API — admin-managed homepage sections, resolved to real
// members server-side (see backend/services/collectionService.js)
export const collectionsAPI = {
  getActive: () => api.get('/collections'),
};

// Cart API
export const cartAPI = {
  get: () => api.get('/cart'),
  add: (productId, quantity, variantId) => api.post('/cart', { productId, quantity, ...(variantId ? { variantId } : {}) }),
  update: (itemId, quantity) => api.put(`/cart/${itemId}`, { quantity }),
  remove: (itemId) => api.delete(`/cart/${itemId}`),
  clear: () => api.delete('/cart'),
  shipping: () => api.get('/cart/shipping'),
};

// Orders API
export const ordersAPI = {
  create: (orderData) => api.post('/orders', orderData),
  getAll: () => api.get('/orders'),
  getById: (id) => api.get(`/orders/${id}`),
  trackOrder: (orderId) => api.get(`/orders/${orderId}/track`),
  cancel: (id) => api.post(`/orders/${id}/cancel`),
  return: (id, reason) => api.post(`/orders/${id}/return`, { reason }),
  applyCoupon: (code) => api.post('/orders/apply-coupon', { code }),
};

// Returns API — read-only for customers; the actual decision/inspection/
// refund actions live on the seller/admin portals (POST /orders/:id/return
// still creates the request itself, see ordersAPI.return above).
export const returnsAPI = {
  getMine: () => api.get('/returns'),
  getById: (id) => api.get(`/returns/${id}`),
};

// Complaints API — raised against one seller's part of an order (see
// backend services/complaintService.js)
export const complaintsAPI = {
  create: (sellerOrderId, category, description) =>
    api.post('/complaints', { sellerOrderId, category, description }),
  getAll: () => api.get('/complaints'),
  getById: (id) => api.get(`/complaints/${id}`),
  addMessage: (id, message) => api.post(`/complaints/${id}/messages`, { message }),
  reopen: (id, reason) => api.post(`/complaints/${id}/reopen`, { reason }),
};

// Reviews API
export const reviewsAPI = {
  getByProduct: (productId) => api.get(`/products/${productId}/reviews`),
  create: (productId, reviewData) => api.post(`/products/${productId}/reviews`, reviewData),
};

// Wishlist API
export const wishlistAPI = {
  get: () => api.get('/wishlist'),
  add: (productId) => api.post('/wishlist', { productId }),
  remove: (productId) => api.delete(`/wishlist/${productId}`),
};

export default api;
