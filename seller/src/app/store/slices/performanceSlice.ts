import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { performanceAPI } from '../../services/endpoints';

export interface SellerPerformance {
  totalOrders: number;
  cancellationRate: number | null;
  returnRate: number | null;
  complaintRate: number | null;
  dispatchSlaCompliance: number | null;
  dispatchViolationCount: number;
  lastSlaViolationAt: string | null;
  flaggedForReview: boolean;
  flaggedAt: string | null;
}

interface PerformanceState {
  data: SellerPerformance | null;
  loading: boolean;
  error: string | null;
}

const initialState: PerformanceState = {
  data: null,
  loading: false,
  error: null,
};

export const fetchPerformance = createAsyncThunk('performance/fetchMine', async (_, { rejectWithValue }) => {
  try {
    const response = await performanceAPI.getMine();
    return response.data.data as SellerPerformance;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch performance metrics');
  }
});

const performanceSlice = createSlice({
  name: 'performance',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPerformance.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPerformance.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(fetchPerformance.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export default performanceSlice.reducer;
