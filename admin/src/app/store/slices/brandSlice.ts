import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { brandAPI } from '../../services/api';

export type BrandVerificationStatus = 'draft' | 'pending' | 'under_review' | 'verified' | 'rejected';

export interface Brand {
  _id: string;
  seller: string;
  /** Added by the admin list: who owns the brand and how many brands they run */
  owner?: { name?: string; businessName?: string; email?: string; brandCount: number };
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  story?: string;
  category?: string;
  website?: string;
  socialLinks: { platform: string; url: string }[];
  verificationStatus: BrandVerificationStatus;
  rejectionReason?: string;
  approvedAt?: string;
  submittedAt?: string;
  brandType?: 'owner' | 'private_label' | 'authorised_reseller';
  isActive: boolean;
  isCurated: boolean;
  curationNote?: string;
  isSpotlighted: boolean;
  spotlightHeadline?: string;
  spotlightNote?: string;
  createdAt?: string;
}

interface BrandState {
  brands: Brand[];
  loading: boolean;
  error: string | null;
  statusFilter: BrandVerificationStatus | 'all';
}

const initialState: BrandState = {
  brands: [],
  loading: false,
  error: null,
  statusFilter: 'all',
};

export const fetchBrands = createAsyncThunk(
  'brand/fetchAll',
  async (status: string | undefined, { rejectWithValue }) => {
    try {
      const response = await brandAPI.getAll(status);
      return response.data.data as Brand[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch brands');
    }
  },
);

export const updateBrandThunk = createAsyncThunk(
  'brand/update',
  async ({ id, data }: { id: string; data: Partial<Brand> }, { rejectWithValue }) => {
    try {
      const response = await brandAPI.update(id, data);
      return response.data.data as Brand;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update brand');
    }
  },
);

export const reviewBrand = createAsyncThunk(
  'brand/review',
  async ({ id, status, reason }: { id: string; status: BrandVerificationStatus; reason?: string }, { rejectWithValue }) => {
    try {
      const response = await brandAPI.review(id, status, reason);
      return response.data.data as Brand;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update verification status');
    }
  },
);

export const setCurationThunk = createAsyncThunk(
  'brand/setCuration',
  async ({ id, isCurated, curationNote }: { id: string; isCurated: boolean; curationNote?: string }, { rejectWithValue }) => {
    try {
      const response = await brandAPI.setCuration(id, isCurated, curationNote);
      return response.data.data as Brand;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update curation status');
    }
  },
);

export const setSpotlightThunk = createAsyncThunk(
  'brand/setSpotlight',
  async (
    { id, isSpotlighted, spotlightHeadline, spotlightNote }: { id: string; isSpotlighted: boolean; spotlightHeadline?: string; spotlightNote?: string },
    { rejectWithValue },
  ) => {
    try {
      const response = await brandAPI.setSpotlight(id, isSpotlighted, spotlightHeadline, spotlightNote);
      return response.data.data as Brand;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update spotlight status');
    }
  },
);

const brandSlice = createSlice({
  name: 'brand',
  initialState,
  reducers: {
    setStatusFilter: (state, action) => {
      state.statusFilter = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchBrands.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBrands.fulfilled, (state, action) => {
        state.loading = false;
        state.brands = action.payload;
      })
      .addCase(fetchBrands.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(updateBrandThunk.fulfilled, (state, action) => {
        const index = state.brands.findIndex((b) => b._id === action.payload._id);
        if (index !== -1) state.brands[index] = { ...state.brands[index], ...action.payload };
      })
      .addCase(reviewBrand.fulfilled, (state, action) => {
        const index = state.brands.findIndex((b) => b._id === action.payload._id);
        if (index !== -1) state.brands[index] = { ...state.brands[index], ...action.payload };
      })
      .addCase(setCurationThunk.fulfilled, (state, action) => {
        const index = state.brands.findIndex((b) => b._id === action.payload._id);
        if (index !== -1) state.brands[index] = { ...state.brands[index], ...action.payload };
      })
      .addCase(setSpotlightThunk.fulfilled, (state, action) => {
        // Spotlighting one brand un-spotlights every other on the server
        // (single-active invariant) — mirror that locally rather than
        // requiring a refetch to see the previous spotlight holder clear.
        if (action.payload.isSpotlighted) {
          state.brands.forEach((b) => {
            if (b._id !== action.payload._id) b.isSpotlighted = false;
          });
        }
        const index = state.brands.findIndex((b) => b._id === action.payload._id);
        if (index !== -1) state.brands[index] = { ...state.brands[index], ...action.payload };
      });
  },
});

export const { setStatusFilter } = brandSlice.actions;
export default brandSlice.reducer;
