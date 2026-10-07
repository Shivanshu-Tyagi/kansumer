import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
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
export const ACCESS_TOKEN_KEY = 'seller_token';
export const REFRESH_TOKEN_KEY = 'seller_refresh_token';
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

export default api;
