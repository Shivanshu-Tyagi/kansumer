import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { settlementAPI } from '../../services/api';

export interface SellerSummary {
  _id: string;
  seller: { _id: string; name: string; businessName?: string; email: string };
  totalSales: number;
  totalCommission: number;
  pendingPayable: number;
}

export interface Payout {
  _id: string;
  seller: { _id: string; name: string; businessName?: string; email: string };
  periodStart: string;
  periodEnd: string;
  totalPayable: number;
  status: 'pending' | 'paid' | 'failed';
  referenceId?: string;
  paidAt?: string;
  createdAt: string;
}

interface SettlementState {
  summaries: SellerSummary[];
  payouts: Payout[];
  loading: boolean;
  running: boolean;
  error: string | null;
}

const initialState: SettlementState = {
  summaries: [],
  payouts: [],
  loading: false,
  running: false,
  error: null,
};

export const fetchSummaries = createAsyncThunk(
  'settlement/fetchSummaries',
  async (_, { rejectWithValue }) => {
    try {
      const response = await settlementAPI.getSummaries();
      return response.data.data as SellerSummary[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch settlement summaries');
    }
  }
);

export const fetchPayouts = createAsyncThunk(
  'settlement/fetchPayouts',
  async (_, { rejectWithValue }) => {
    try {
      const response = await settlementAPI.getPayouts();
      return response.data.payouts as Payout[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch payouts');
    }
  }
);

export const runSettlementCycle = createAsyncThunk(
  'settlement/runCycle',
  async (_, { rejectWithValue, dispatch }) => {
    try {
      const response = await settlementAPI.runCycle();
      await dispatch(fetchSummaries());
      await dispatch(fetchPayouts());
      return response.data.data as Payout[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to run settlement cycle');
    }
  }
);

export const markPayoutPaid = createAsyncThunk(
  'settlement/markPaid',
  async ({ id, referenceId }: { id: string; referenceId?: string }, { rejectWithValue }) => {
    try {
      const response = await settlementAPI.markPaid(id, referenceId);
      return response.data.data as Payout;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to mark payout paid');
    }
  }
);

const settlementSlice = createSlice({
  name: 'adminSettlement',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSummaries.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSummaries.fulfilled, (state, action) => {
        state.loading = false;
        state.summaries = action.payload;
      })
      .addCase(fetchSummaries.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchPayouts.fulfilled, (state, action) => {
        state.payouts = action.payload;
      })
      .addCase(runSettlementCycle.pending, (state) => {
        state.running = true;
      })
      .addCase(runSettlementCycle.fulfilled, (state) => {
        state.running = false;
      })
      .addCase(runSettlementCycle.rejected, (state, action) => {
        state.running = false;
        state.error = action.payload as string;
      })
      .addCase(markPayoutPaid.fulfilled, (state, action) => {
        const index = state.payouts.findIndex((p) => p._id === action.payload._id);
        if (index !== -1) state.payouts[index] = action.payload;
      });
  },
});

export default settlementSlice.reducer;
