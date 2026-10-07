import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { reportAPI } from '../../services/api';

interface SalesRow {
  month: string;
  revenue: number;
  orders: number;
  avgOrder: number;
}

interface ProductRow {
  product: string;
  sold: number;
  revenue: number;
}

interface ReportState {
  salesData: SalesRow[];
  productData: ProductRow[];
  loading: boolean;
  error: string | null;
}

const initialState: ReportState = {
  salesData: [],
  productData: [],
  loading: false,
  error: null,
};

export const fetchSalesReport = createAsyncThunk(
  'report/fetchSales',
  async (_, { rejectWithValue }) => {
    try {
      const response = await reportAPI.getSales();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch sales report');
    }
  }
);

export const fetchProductReport = createAsyncThunk(
  'report/fetchProducts',
  async (_, { rejectWithValue }) => {
    try {
      const response = await reportAPI.getProducts();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch product report');
    }
  }
);

const reportSlice = createSlice({
  name: 'report',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSalesReport.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSalesReport.fulfilled, (state, action) => {
        state.loading = false;
        state.salesData = action.payload;
      })
      .addCase(fetchProductReport.fulfilled, (state, action) => {
        state.productData = action.payload;
      });
  },
});

export default reportSlice.reducer;
