import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { brandAPI } from '../../services/endpoints';
import { login, logout, register } from './authSlice';
import type { Brand, BrandInput } from '../../types/brand';

interface BrandState {
  brands: Brand[];
  loading: boolean; // initial fetch
  saving: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  loaded: boolean;
}

const initialState: BrandState = {
  brands: [],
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

type Rejected = { rejectValue: ReturnType<typeof extractError> };

/** Every brand this seller owns. */
export const fetchMyBrands = createAsyncThunk<Brand[], void, Rejected>('brand/fetchMine', async (_, { rejectWithValue }) => {
  try {
    const res = await brandAPI.list();
    return res.data.data as Brand[];
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});
/** Older name, still used by a few screens. */
export const fetchMyBrand = fetchMyBrands;

/** Creates a brand (no id) or edits one of the seller's own (with id). */
export const saveBrand = createAsyncThunk<Brand, { id?: string; data: BrandInput }, Rejected>('brand/save', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = id ? await brandAPI.update(id, data) : await brandAPI.create(data);
    return res.data.data as Brand;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const deleteBrand = createAsyncThunk<string, string, Rejected>('brand/delete', async (id, { rejectWithValue }) => {
  try {
    await brandAPI.remove(id);
    return id;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const submitBrand = createAsyncThunk<Brand, string, Rejected>('brand/submit', async (id, { rejectWithValue }) => {
  try {
    return (await brandAPI.submit(id)).data.data as Brand;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const uploadBrandLogo = createAsyncThunk<Brand, { id: string; file: File }, Rejected>('brand/logo', async ({ id, file }, { rejectWithValue }) => {
  try {
    return (await brandAPI.uploadLogo(id, file)).data.data as Brand;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const uploadBrandDocument = createAsyncThunk<Brand, { id: string; type: string; file: File }, Rejected>('brand/uploadDocument', async ({ id, type, file }, { rejectWithValue }) => {
  try {
    return (await brandAPI.uploadDocument(id, type, file)).data.data as Brand;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const deleteBrandDocument = createAsyncThunk<Brand, { id: string; type: string; file?: string }, Rejected>('brand/deleteDocument', async ({ id, type, file }, { rejectWithValue }) => {
  try {
    return (await brandAPI.deleteDocument(id, type, file)).data.data as Brand;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

/** A brand products can be listed under right now (verified, active, and any authorisation still valid). */
export const isListable = (b?: Brand | null) => !!b && b.verificationStatus === 'verified' && b.isActive && !b.blockReason;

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
      .addCase(fetchMyBrands.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyBrands.fulfilled, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.brands = action.payload;
      })
      .addCase(fetchMyBrands.rejected, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.error = action.payload?.message || 'Failed to load your brands';
      })
      .addCase(saveBrand.pending, (state) => {
        state.saving = true;
        state.error = null;
        state.fieldErrors = {};
      })
      .addCase(saveBrand.fulfilled, (state, action) => {
        state.saving = false;
        state.loaded = true;
        const i = state.brands.findIndex((b) => b._id === action.payload._id);
        if (i >= 0) state.brands[i] = { ...state.brands[i], ...action.payload };
        else state.brands.push({ ...action.payload, productCount: 0 });
      })
      .addCase(saveBrand.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload?.message || action.error.message || 'Request failed';
        state.fieldErrors = action.payload?.fieldErrors || {};
      })
      .addCase(deleteBrand.fulfilled, (state, action) => {
        state.brands = state.brands.filter((b) => b._id !== action.payload);
      });
    // submit / logo / documents all answer with the updated brand
    [submitBrand, uploadBrandLogo, uploadBrandDocument, deleteBrandDocument].forEach((thunk) => {
      builder.addCase(thunk.fulfilled, (state, action) => {
        const i = state.brands.findIndex((b) => b._id === action.payload._id);
        if (i >= 0) state.brands[i] = action.payload;
        else state.brands.push(action.payload);
      });
    });
  },
});

export const { clearBrandError } = brandSlice.actions;
export default brandSlice.reducer;
