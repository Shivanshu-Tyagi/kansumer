import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { returnsAPI } from '../../services/api';

export interface ReturnCase {
  _id: string;
  order: { _id: string; orderNumber: string };
  sellerOrder: {
    _id: string;
    items: { productId: string; productTitle: string; quantity: number; total: number }[];
    payableAmount: number;
  };
  customer: { _id: string; name: string; email: string };
  seller: { _id: string; name: string; businessName?: string; email: string };
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'pickup_scheduled' | 'picked_up' | 'in_transit' | 'received' | 'refunded';
  sellerDecision?: { decidedAt: string; rejectionReason?: string };
  inspectionResult: 'pending' | 'pass' | 'fail';
  inspectionNote?: string;
  refundAmount?: number;
  isOverdue?: boolean;
  escalatedAt?: string;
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

export const fetchAllReturns = createAsyncThunk(
  'adminReturns/fetchAll',
  async (params: any, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.getAll(params);
      return response.data.returns as ReturnCase[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch returns');
    }
  }
);

export const processRefund = createAsyncThunk(
  'adminReturns/refund',
  async ({ id, override }: { id: string; override?: boolean }, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.refund(id, override);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to process refund');
    }
  }
);

export const escalateReturn = createAsyncThunk(
  'adminReturns/escalate',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.escalate(id);
      return response.data.data as ReturnCase;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to escalate return');
    }
  }
);

const returnsSlice = createSlice({
  name: 'adminReturns',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAllReturns.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAllReturns.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchAllReturns.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(processRefund.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(escalateReturn.fulfilled, (state, action) => {
        const index = state.items.findIndex((r) => r._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      });
  },
});

export default returnsSlice.reducer;
