import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { dashboardAPI } from '../../services/endpoints';

interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  pendingOrders: number;
  lowStockProducts: number;
  revenueGrowth: number;
  ordersGrowth: number;
  dispatchOverdueCount?: number;
  openComplaintsCount?: number;
  pendingReturnsCount?: number;
}

interface RevenueData {
  date: string;
  revenue: number;
  orders: number;
}

interface DashboardState {
  stats: DashboardStats | null;
  revenueData: RevenueData[];
  loading: boolean;
  error: string | null;
}

const initialState: DashboardState = {
  stats: null,
  revenueData: [],
  loading: false,
  error: null,
};

export const fetchDashboardStats = createAsyncThunk(
  'dashboard/fetchStats',
  async (_, { rejectWithValue }) => {
    try {
      const response = await dashboardAPI.getStats();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch dashboard stats');
    }
  }
);

export const fetchRevenueData = createAsyncThunk('dashboard/fetchRevenue', async () => {
  const response = await dashboardAPI.getRevenueData();
  return response.data.data;
});

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardStats.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchDashboardStats.fulfilled, (state, action) => {
        state.loading = false;
        state.stats = action.payload;
      })
      .addCase(fetchDashboardStats.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchRevenueData.fulfilled, (state, action) => {
        state.revenueData = action.payload;
      });
  },
});

export default dashboardSlice.reducer;