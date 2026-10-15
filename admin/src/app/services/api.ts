import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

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
export const ACCESS_TOKEN_KEY = 'admin_token';
export const REFRESH_TOKEN_KEY = 'admin_refresh_token';
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';
const EXPIRY_SKEW_MS = 30_000;

// Endpoints that never carry a session (a 401 here means bad credentials, not
// an expired session) — no token attached, no refresh attempted
const PUBLIC_AUTH_PATH =
  /\/auth\/(login|register|admin\/login|seller\/login|seller\/register|verify-email|seller\/verify-email|resend-otp|forgot-password|verify-reset-otp|reset-password|refresh)$/;

export const saveTokens = ({ token, refreshToken }: { token?: string; refreshToken?: string }) => {
  if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
};

export const clearTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

const tokenExpiryMs = (jwt: string) => {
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

let refreshInFlight: Promise<string | null> | null = null;

export const refreshAccessToken = () => {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return Promise.resolve(null);
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(`${api.defaults.baseURL}/auth/refresh`, { refreshToken }, { timeout: 10000 })
      .then((res: any) => {
        const data = res.data.data || res.data;
        saveTokens({ token: data.token, refreshToken: data.refreshToken });
        return data.token as string;
      })
      .catch((err: any) => {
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
  async (config: any) => {
    if (PUBLIC_AUTH_PATH.test(config.url || '')) return config;
    let token = localStorage.getItem(ACCESS_TOKEN_KEY);
    const expiresAt = token ? tokenExpiryMs(token) : null;
    if (expiresAt && expiresAt - Date.now() < EXPIRY_SKEW_MS && localStorage.getItem(REFRESH_TOKEN_KEY)) {
      token = (await refreshAccessToken()) || localStorage.getItem(ACCESS_TOKEN_KEY);
    }
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error: any) => Promise.reject(error)
);

api.interceptors.response.use(
  (response: any) => response,
  async (error: any) => {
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

export const authAPI = {
  login: (credentials: any) => api.post('/auth/admin/login', credentials),
  getProfile: () => api.get('/auth/profile'),
  updateProfile: (data: any) => api.put('/auth/profile', data),
};

export const dashboardAPI = {
  getStats: () => api.get('/stats'),
  getRevenueTrend: () => api.get('/stats/revenue'),
};

export const categoryAPI = {
  getSummary: () => api.get('/categories/summary'),
};

// Brands are created by sellers from their own portal (one brand per seller) —
// admin only reviews, corrects, or suspends them.
export const brandAPI = {
  getAll: (status?: string) => api.get('/brands', { params: status ? { status } : undefined }),
  getOne: (id: string) => api.get(`/brands/${id}`),
  update: (id: string, data: any) => api.put(`/brands/${id}`, data),
  review: (id: string, status: string, reason?: string) => api.patch(`/brands/${id}/review`, { status, reason }),
  setCuration: (id: string, isCurated: boolean, curationNote?: string) =>
    api.patch(`/brands/${id}/curate`, { isCurated, curationNote }),
  setSpotlight: (id: string, isSpotlighted: boolean, spotlightHeadline?: string, spotlightNote?: string) =>
    api.patch(`/brands/${id}/spotlight`, { isSpotlighted, spotlightHeadline, spotlightNote }),
  getSpotlight: () => api.get('/brands/spotlight'),
};

export const collectionAPI = {
  getAll: () => api.get('/collections'),
  create: (data: any) => api.post('/collections', data),
  update: (id: string, data: any) => api.put(`/collections/${id}`, data),
  delete: (id: string) => api.delete(`/collections/${id}`),
  reorder: (orderedIds: string[]) => api.patch('/collections/reorder', { orderedIds }),
};

export const brandLeadAPI = {
  getAll: (status?: string) => api.get('/brand-leads', { params: status ? { status } : undefined }),
  getById: (id: string) => api.get(`/brand-leads/${id}`),
  create: (data: any) => api.post('/brand-leads', data),
  update: (id: string, data: any) => api.put(`/brand-leads/${id}`, data),
  updateStatus: (id: string, status: string) => api.patch(`/brand-leads/${id}/status`, { status }),
  link: (id: string, brandId: string) => api.patch(`/brand-leads/${id}/link`, { brandId }),
  delete: (id: string) => api.delete(`/brand-leads/${id}`),
};

export const productAPI = {
  getAll: (params?: any) => api.get('/products', { params }),
  getById: (id: string) => api.get(`/products/${id}`),
  updateStatus: (id: string, status: string, reason?: string) => api.patch(`/products/${id}/status`, { status, reason }),
  update: (id: string, data: any) => api.put(`/products/${id}`, data),
  moderationCounts: () => api.get('/products/moderation-counts'),
};

export const orderAPI = {
  getAll: (params?: any) => api.get('/orders/all', { params }),
  cancel: (id: string) => api.post(`/orders/${id}/admin-cancel`),
};

export const reportAPI = {
  getSales: () => api.get('/reports/sales'),
  getProducts: () => api.get('/reports/products'),
};

export const sellerAPI = {
  getAll: () => api.get('/users', { params: { role: 'seller' } }),
  updateStatus: (id: string, status: string) => api.patch(`/users/${id}/status`, { id, status, role: 'seller' }),
};

export const userAPI = {
  getAll: () => api.get('/users', { params: { role: 'user' } }),
  getById: (id: string) => api.get(`/users/${id}`),
  updateStatus: (id: string, status: string) => api.patch(`/users/${id}/status`, { id, status, role: 'user' }),
};

export const taxAPI = {
  getAll: () => api.get('/tax'),
  create: (data: any) => api.post('/tax', data),
  deleteRule: (id: string) => api.delete(`/tax/${id}`),
};

// Coupons — platform-wide ones (funded by the platform) are created here;
// sellers create their own promotions from the seller portal.
export const couponAPI = {
  getAll: (params?: any) => api.get('/coupons', { params }),
  create: (data: any) => api.post('/coupons', data),
  update: (id: string, data: any) => api.put(`/coupons/${id}`, data),
  delete: (id: string) => api.delete(`/coupons/${id}`),
};

export const reviewAPI = {
  getAll: () => api.get('/reviews'),
  updateStatus: (id: string, status: string) => api.patch(`/reviews/${id}/status`, { status }),
};

// Marketplace-wide business rules (settlement cycle; see backend
// routes/platformSettings.js for where later rules like dispatch SLA land)
export const settingsAPI = {
  get: () => api.get('/settings'),
  update: (data: { settlementCycleDays?: number; complaintSlaHours?: number; returnResponseHours?: number; refundResponseHours?: number; slaViolationsBeforeAdminAlert?: number; slaViolationsBeforeFlag?: number; supportEmail?: string }) =>
    api.put('/settings', data),
};

// Seller settlement ledger + payouts (see backend services/settlementService.js)
export const settlementAPI = {
  getSummaries: () => api.get('/admin/settlements'),
  runCycle: () => api.post('/admin/settlements/run'),
  getPayouts: (params?: any) => api.get('/admin/settlements/payouts', { params }),
  markPaid: (id: string, referenceId?: string) => api.patch(`/admin/settlements/payouts/${id}/mark-paid`, { referenceId }),
};

// Returns oversight + the refund decision, which is platform-controlled
// (see backend services/returnService.js) — approve/reject and receive
// inspection are the owning seller's own calls, not exposed here.
export const returnsAPI = {
  getAll: (params?: any) => api.get('/returns/admin/all', { params }),
  refund: (id: string, override?: boolean) => api.post(`/returns/${id}/refund`, { override }),
  escalate: (id: string) => api.patch(`/returns/${id}/escalate`),
};

// Complaints oversight — escalation is admin-only, resolving is also
// available here as a convenience alongside the seller's own resolve
// (see backend services/complaintService.js)
export const complaintsAPI = {
  getAll: (params?: any) => api.get('/complaints/admin/all', { params }),
  addMessage: (id: string, message: string) => api.post(`/complaints/${id}/messages`, { message }),
  escalate: (id: string) => api.patch(`/complaints/${id}/escalate`),
  resolve: (id: string, resolution?: string) => api.patch(`/complaints/${id}/resolve`, { resolution }),
};

// Seller support tickets (see backend services/ticketService.js). Messages with `internal: true` are private notes.
export const ticketsAPI = {
  getAll: (params?: any) => api.get('/admin/tickets', { params }),
  addMessage: (id: string, message: string, internal = false) => api.post(`/admin/tickets/${id}/messages`, { message, internal }),
  update: (id: string, patch: { priority?: string; assign?: 'me' | null }) => api.patch(`/admin/tickets/${id}`, patch),
  resolve: (id: string, resolution: string) => api.patch(`/admin/tickets/${id}/resolve`, { resolution }),
};

export const integrationsAPI = {
  getMail: () => api.get('/integrations/mail'),
  saveMail: (data: any) => api.put('/integrations/mail', data),
  testMail: (to: string) => api.post('/integrations/mail/test', { to }),
  previewTemplate: (key: string) => api.get(`/integrations/mail/templates/${key}/preview`),
};

export default api;
