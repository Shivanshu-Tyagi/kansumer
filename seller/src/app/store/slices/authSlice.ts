import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authAPI } from '../../services/endpoints';

interface User {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  sellerStatus?: 'pending' | 'approved' | 'blocked';
  businessName?: string;
  avatar?: string;
}

const clearStoredSession = () => {
  localStorage.removeItem('seller_token');
  localStorage.removeItem('seller_refresh_token');
};

/** Only accounts with the seller role may use this dashboard. */
const assertSeller = (user: User | null | undefined) => {
  if (!user || user.role !== 'seller') {
    clearStoredSession();
    throw new Error('This account is not registered as a seller');
  }
};

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  /** true once the stored token has been verified against /auth/profile */
  verified: boolean;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: localStorage.getItem('seller_token') || null,
  refreshToken: localStorage.getItem('seller_refresh_token') || null,
  isAuthenticated: !!localStorage.getItem('seller_token'),
  verified: false,
  loading: false,
  error: null,
};

export interface AuthFailure {
  message: string;
  code?: string;
  email?: string;
}

const failure = (error: any, fallback: string): AuthFailure => {
  const body = error.response?.data || {};
  return { message: body.message || error.message || fallback, code: body.code, email: body.data?.email };
};

export const login = createAsyncThunk<
  { token: string; refreshToken: string; user: User },
  { email: string; password: string },
  { rejectValue: AuthFailure }
>('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const response = await authAPI.login(credentials);
    const { token, refreshToken, user } = response.data.data;
    assertSeller(user);
    localStorage.setItem('seller_token', token);
    localStorage.setItem('seller_refresh_token', refreshToken);
    return { token, refreshToken, user };
  } catch (error: any) {
    return rejectWithValue(failure(error, 'Login failed'));
  }
});

export const verifyEmail = createAsyncThunk<
  { token: string; refreshToken: string; user: User },
  { email: string; otp: string },
  { rejectValue: AuthFailure }
>('auth/verifyEmail', async ({ email, otp }, { rejectWithValue }) => {
  try {
    const response = await authAPI.verifyEmail(email, otp);
    const { token, refreshToken, user } = response.data.data;
    assertSeller(user);
    localStorage.setItem('seller_token', token);
    localStorage.setItem('seller_refresh_token', refreshToken);
    return { token, refreshToken, user };
  } catch (error: any) {
    return rejectWithValue(failure(error, 'Verification failed'));
  }
});

export const register = createAsyncThunk<
  { token: string | null; refreshToken: string | null; user: User | null; requiresVerification: boolean; email: string },
  { name: string; email: string; phone?: string; password: string; role: string },
  { rejectValue: AuthFailure }
>('auth/register', async (data, { rejectWithValue }) => {
  try {
    const response = await authAPI.register(data);
    const { token, refreshToken, user, requiresVerification, email } = response.data.data;
    if (requiresVerification || !token) {
      // Account created but must be verified with the emailed code first
      return { token: null, refreshToken: null, user: null, requiresVerification: true, email: email || data.email };
    }
    assertSeller(user);
    localStorage.setItem('seller_token', token);
    localStorage.setItem('seller_refresh_token', refreshToken);
    return { token, refreshToken, user, requiresVerification: false, email: user.email };
  } catch (error: any) {
    return rejectWithValue(failure(error, 'Registration failed'));
  }
});

export const fetchProfile = createAsyncThunk(
  'auth/fetchProfile',
  async (_, { rejectWithValue }) => {
    try {
      const response = await authAPI.getProfile();
      const user = response.data.data;
      assertSeller(user);
      return user;
    } catch (error: any) {
      // Any failure (expired token, wrong role, deactivated account) ends the session
      clearStoredSession();
      return rejectWithValue(error.response?.data?.message || error.message || 'Failed to fetch profile');
    }
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async () => {
    clearStoredSession();
    return null;
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.verified = true;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.user = action.payload.user;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Login failed';
      })
      .addCase(verifyEmail.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.verified = true;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.user = action.payload.user;
      })
      .addCase(verifyEmail.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Verification failed';
      })
      .addCase(register.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.loading = false;
        const signedIn = !!action.payload.token;
        state.isAuthenticated = signedIn;
        state.verified = signedIn;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.user = action.payload.user;
      })
      .addCase(register.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Registration failed';
      })
      .addCase(fetchProfile.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.verified = true;
        state.user = action.payload;
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        state.loading = false;
        state.verified = false;
        state.isAuthenticated = false;
        state.token = null;
        state.refreshToken = null;
        state.user = null;
        state.error = (action.payload as string) || null;
      })
      .addCase(logout.fulfilled, (state) => {
        state.isAuthenticated = false;
        state.verified = false;
        state.token = null;
        state.refreshToken = null;
        state.user = null;
        state.error = null;
      });
  },
});

export const { clearError } = authSlice.actions;
export default authSlice.reducer;