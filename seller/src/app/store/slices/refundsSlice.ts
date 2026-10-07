import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { returnsAPI } from '../../services/endpoints';

export interface ReturnCase {
  _id: string;
  order: { _id: string; orderNumber: string };
  sellerOrder: {
    _id: string;
    items: { productId: string; productTitle: string; quantity: number; total: number }[];
    payableAmount: number;
  };
  customer: { _id: string; name: string; email: string };
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'pickup_scheduled' | 'picked_up' | 'in_transit' | 'received' | 'refunded';
  sellerDecision?: { decidedAt: string; rejectionReason?: string };
  returnShipmentId?: string;
  returnAwb?: string;
  returnTrackingUrl?: string;
  pickupScheduledAt?: string;
  pickedUpAt?: string;
  inspectionResult: 'pending' | 'pass' | 'fail';
  inspectionNote?: string;
  refundAmount?: number;
  isOverdue?: boolean;
  createdAt: string;
}

interface ReturnsState {
  items: ReturnCase[];
  loading: boolean;
  error: string | null;
}

const initialState: ReturnsState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchReturns = createAsyncThunk('returns/fetchMine', async (_, { rejectWithValue }) => {
  try {
    const response = await returnsAPI.getMine();
    return response.data.data as ReturnCase[];
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch return requests');
  }
});

export const reviewReturn = createAsyncThunk(
  'returns/review',
  async ({ id, decision, reason }: { id: string; decision: 'approved' | 'rejected'; reason?: string }, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.review(id, decision, reason);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update return request');
    }
  }
);

export const markReturnReceived = createAsyncThunk(
  'returns/markReceived',
  async ({ id, inspectionResult, note }: { id: string; inspectionResult: 'pass' | 'fail'; note?: string }, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.markReceived(id, inspectionResult, note);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to record inspection');
    }
  }
);

export const scheduleReturnPickup = createAsyncThunk(
  'returns/schedulePickup',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.schedulePickup(id);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to schedule pickup');
    }
  }
);

export const advanceReturnPickupStatus = createAsyncThunk(
  'returns/advancePickupStatus',
  async ({ id, status }: { id: string; status: 'picked_up' | 'in_transit' }, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.advancePickupStatus(id, status);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update pickup status');
    }
  }
);

const refundsSlice = createSlice({
  name: 'returns',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchReturns.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchReturns.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchReturns.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(reviewReturn.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(markReturnReceived.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(scheduleReturnPickup.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(advanceReturnPickupStatus.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      });
  },
});

export default refundsSlice.reducer;
