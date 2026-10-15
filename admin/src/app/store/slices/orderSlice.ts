import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { orderAPI } from '../../services/api';

interface SellerOrderSummary {
  _id: string;
  seller: { _id: string; name?: string; businessName?: string; email?: string } | string;
  status: string;
  items: any[];
  trackingId?: string;
  courierName?: string;
  awb?: string;
  trackingUrl?: string;
  shippedAt?: string;
  deliveredAt?: string;
  pickupLocationName?: string | null;
}

export interface Order {
  _id: string;
  orderNumber?: string;
  userId: any;
  items: any[];
  totalAmount?: number;
  discountAmount?: number;
  shippingCost?: number;
  finalAmount: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string;
  shippingAddress?: {
    name?: string;
    phone?: string;
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  sellerOrders?: SellerOrderSummary[];
  createdAt: string;
}

interface Pagination {
  total: number;
  page: number;
  pages: number;
  limit: number;
}

interface OrderState {
  orders: Order[];
  pagination: Pagination | null;
  loading: boolean;
  error: string | null;
}

const initialState: OrderState = {
  orders: [],
  pagination: null,
  loading: false,
  error: null,
};

export const fetchOrders = createAsyncThunk(
  'order/fetchAll',
  async (params: any, { rejectWithValue }) => {
    try {
      const response = await orderAPI.getAll(params);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch orders');
    }
  }
);

// Admin previously had no way to cancel or intervene on a whole Order at
// all — only ever a viewer. Same real scope as the customer's own cancel:
// only still-cancellable (pending/processing) sub-orders, not a
// force-cancel-after-shipment flow this codebase has no refund/reverse-
// logistics story for.
export const cancelOrder = createAsyncThunk(
  'order/cancel',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await orderAPI.cancel(id);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to cancel order');
    }
  }
);

const orderSlice = createSlice({
  name: 'order',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchOrders.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchOrders.fulfilled, (state, action) => {
        state.loading = false;
        state.orders = action.payload.orders || (Array.isArray(action.payload) ? action.payload : []);
        state.pagination = action.payload.pagination || null;
      })
      .addCase(fetchOrders.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(cancelOrder.fulfilled, (state, action) => {
        const index = state.orders.findIndex((o) => o._id === action.payload._id);
        if (index !== -1) {
          state.orders[index] = action.payload;
        }
      });
  },
});

export default orderSlice.reducer;
