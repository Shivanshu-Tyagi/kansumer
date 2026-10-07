import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { settlementAPI } from '../../services/endpoints';

export interface LedgerEntry {
  _id: string;
  sellerOrder: {
    _id: string;
    status: string;
    order: { _id: string; orderNumber: string };
  };
  type: 'sale' | 'commission' | 'refund' | 'cancellation' | 'adjustment';
  amount: number;
  payout: string | null;
  createdAt: string;
}

export interface Payout {
  _id: string;
  periodStart: string;
  periodEnd: string;
  totalPayable: number;
  status: 'pending' | 'paid' | 'failed';
  referenceId?: string;
  paidAt?: string;
  createdAt: string;
}

export interface SettlementSummary {
  totalSales: number;
  totalCommission: number;
  totalPaid: number;
  pendingPayable: number;
}

interface SettlementState {
  entries: LedgerEntry[];
  payouts: Payout[];
  summary: SettlementSummary | null;
  loading: boolean;
  error: string | null;
}

const initialState: SettlementState = {
  entries: [],
  payouts: [],
  summary: null,
  loading: false,
  error: null,
};

export const fetchMySettlement = createAsyncThunk(
  'settlement/fetchMine',
  async (_, { rejectWithValue }) => {
    try {
      const response = await settlementAPI.getMine();
      return response.data as { entries: LedgerEntry[]; payouts: Payout[]; summary: SettlementSummary };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to load settlement data');
    }
  }
);

const settlementSlice = createSlice({
  name: 'settlement',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchMySettlement.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMySettlement.fulfilled, (state, action) => {
        state.loading = false;
        state.entries = action.payload.entries;
        state.payouts = action.payload.payouts;
        state.summary = action.payload.summary;
      })
      .addCase(fetchMySettlement.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export default settlementSlice.reducer;
