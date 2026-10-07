import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { sellerAPI } from '../../services/api';

export interface Seller {
  _id: string;
  name: string;
  businessName: string;
  email: string;
  phone?: string;
  sellerStatus: 'pending' | 'approved' | 'blocked';
  rating: number;
  createdAt: string;
  // onboarding summary attached by GET /users?role=seller
  onboarding?: {
    completionPercent: number;
    isComplete: boolean;
    status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';
    submittedAt?: string;
  };
  businessType?: string;
  gstin?: string;
  // dispatch-SLA record attached by GET /users?role=seller — see
  // backend services/sellerPerformanceService.js for the full metrics
  slaRecord?: {
    dispatchViolationCount: number;
    flaggedForReview: boolean;
    lastViolationAt?: string;
  };
}

interface SellerState {
  sellers: Seller[];
  loading: boolean;
  error: string | null;
}

const initialState: SellerState = {
  sellers: [],
  loading: false,
  error: null,
};

export const fetchSellers = createAsyncThunk(
  'seller/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const response = await sellerAPI.getAll();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch sellers');
    }
  }
);

export const updateSellerStatusThunk = createAsyncThunk(
  'seller/updateStatus',
  async ({ id, status }: { id: string, status: string }, { rejectWithValue }) => {
    try {
      const response = await sellerAPI.updateStatus(id, status);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update status');
    }
  }
);

const sellerSlice = createSlice({
  name: 'seller',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSellers.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSellers.fulfilled, (state, action) => {
        state.loading = false;
        state.sellers = action.payload;
      })
      .addCase(updateSellerStatusThunk.fulfilled, (state, action) => {
        const index = state.sellers.findIndex(s => s._id === action.payload._id);
        if (index !== -1) state.sellers[index] = action.payload;
      });
  },
});

export default sellerSlice.reducer;
