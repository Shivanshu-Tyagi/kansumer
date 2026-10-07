import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { brandAPI } from '../../services/endpoints';
import { login, logout, register } from './authSlice';
import type { Brand, BrandInput } from '../../types/brand';

interface BrandState {
  brand: Brand | null;
  loading: boolean; // initial fetch
  saving: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  loaded: boolean;
}

const initialState: BrandState = {
  brand: null,
  loading: false,
  saving: false,
  error: null,
  fieldErrors: {},
  loaded: false,
};

const extractError = (error: any) => {
  const data = error?.response?.data;
  const fieldErrors: Record<string, string> = {};
  if (Array.isArray(data?.errors)) {
    data.errors.forEach((e: { field: string; message: string }) => {
      fieldErrors[e.field] = e.message;
    });
  }
  return {
    message: data?.message || error?.message || 'Something went wrong',
    fieldErrors,
  };
};

export const fetchMyBrand = createAsyncThunk<Brand | null, void, { rejectValue: ReturnType<typeof extractError> }>(
  'brand/fetchMine',
  async (_, { rejectWithValue }) => {
    try {
      const res = await brandAPI.getMine();
      return res.data.data as Brand | null;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const saveMyBrand = createAsyncThunk<Brand, BrandInput, { rejectValue: ReturnType<typeof extractError> }>(
  'brand/saveMine',
  async (data, { rejectWithValue }) => {
    try {
      const res = await brandAPI.saveMine(data);
      return res.data.data as Brand;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

const brandSlice = createSlice({
  name: 'sellerBrand',
  initialState,
  reducers: {
    clearBrandError: (state) => {
      state.error = null;
      state.fieldErrors = {};
    },
  },
  extraReducers: (builder) => {
    builder
      // a different seller may sign in — never show stale brand data
      .addCase(logout.fulfilled, () => initialState)
      .addCase(login.fulfilled, () => initialState)
      .addCase(register.fulfilled, () => initialState)
      .addCase(fetchMyBrand.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyBrand.fulfilled, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.brand = action.payload;
      })
      .addCase(fetchMyBrand.rejected, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.error = action.payload?.message || 'Failed to load brand profile';
      })
      .addCase(saveMyBrand.pending, (state) => {
        state.saving = true;
        state.error = null;
        state.fieldErrors = {};
      })
      .addCase(saveMyBrand.fulfilled, (state, action) => {
        state.saving = false;
        state.loaded = true;
        state.brand = action.payload;
      })
      .addCase(saveMyBrand.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload?.message || action.error.message || 'Request failed';
        state.fieldErrors = action.payload?.fieldErrors || {};
      });
  },
});

export const { clearBrandError } = brandSlice.actions;
export default brandSlice.reducer;
