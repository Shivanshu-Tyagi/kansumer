import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { orderAPI } from '../../services/endpoints';

export interface OrderItem {
  productId: string;
  productTitle: string;
  productImage?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface ParentOrderRef {
  _id: string;
  orderNumber: string;
  userId: { name: string; email: string; phone?: string } | string;
  shippingAddress: {
    name: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
}

// One seller's slice of a checkout — never the whole (possibly multi-seller) order.
export interface SellerOrder {
  _id: string;
  order: ParentOrderRef;
  seller: string;
  items: OrderItem[];
  subtotal: number;
  commissionPercent: number;
  commissionAmount: number;
  payableAmount: number;
  status:
    | 'pending'
    | 'processing'
    | 'shipped'
    | 'in_transit'
    | 'out_for_delivery'
    | 'delivered'
    | 'failed_delivery'
    | 'rto'
    | 'cancelled'
    | 'returned';
  trackingId?: string;
  shipmentId?: string;
  awb?: string;
  courierName?: string;
  trackingUrl?: string;
  pickupLocationId?: string;
  pickupLocationName?: string;
  shippedAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  lastCourierUpdateAt?: string;
  createdAt: string;
  updatedAt: string;
  // Transient, not a real persisted field — only present right after
  // createOrderShipment resolves, carrying the real reason AWB assignment
  // failed (if it did) so the UI can show it once. Never comes back from a
  // plain fetchOrders/fetchOrderById.
  awbError?: string | null;
}

interface OrdersState {
  items: SellerOrder[];
  loading: boolean;
  error: string | null;
}

const initialState: OrdersState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchOrders = createAsyncThunk(
  'orders/fetchOrders',
  async (_, { rejectWithValue }) => {
    try {
      const response = await orderAPI.getAll();
      return response.data.sellerOrders || response.data.data || response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch orders');
    }
  }
);

// A direct visit/refresh/bookmark of an order detail URL used to arrive
// with an empty `items` list (this slice was only ever populated by the
// Orders list page), so OrderDetails.tsx worked around it by re-fetching
// the ENTIRE order list just to find the one order it needed. This fetches
// just that one order instead — a real single-order endpoint already exists.
export const fetchOrderById = createAsyncThunk(
  'orders/fetchOrderById',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await orderAPI.getById(id);
      return response.data.data || response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to load order');
    }
  }
);

export const updateOrderStatus = createAsyncThunk(
  'orders/updateStatus',
  async ({ id, status }: { id: string; status: string }, { rejectWithValue }) => {
    try {
      const response = await orderAPI.updateStatus(id, status);
      return response.data.data || response.data;
    } catch (error: any) {
      // Same rejectWithValue pattern as createOrderShipment below — without
      // it, .unwrap() throws the raw axios error object instead of the
      // backend's real, specific message (e.g. "Cannot change status from
      // pending to delivered" — see sellerOrderService.ALLOWED_TRANSITIONS),
      // and the caller has no clean string to show the seller.
      return rejectWithValue(error.response?.data?.message || 'Failed to update status');
    }
  }
);

// Creates the Shiprocket shipment for one sellerOrder and books a courier/AWB
// in the same request (see backend sellerOrderService.createShipment) —
// re-fetches the sellerOrder afterward since the shipment response itself
// doesn't carry the updated SellerOrder fields (awb, trackingUrl, ...).
export const createOrderShipment = createAsyncThunk(
  'orders/createShipment',
  async ({ id, pickupLocationId }: { id: string; pickupLocationId?: string }, { rejectWithValue }) => {
    try {
      const shipmentRes = await orderAPI.createShipment(id, pickupLocationId);
      const response = await orderAPI.getById(id);
      const order = response.data.data || response.data;
      // The real reason AWB assignment failed (if it did) only exists on
      // this immediate creation response, not on the refetched order — carry
      // it along so the caller can show it once, right when it's relevant.
      return { ...order, awbError: shipmentRes.data.data?.awbError || null };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create shipment');
    }
  }
);

// Recovery path for a shipment that exists but never got a courier assigned
// (no courier serviceable at creation time) — previously had no UI at all,
// the seller was just stuck with "no courier assigned yet" forever.
export const retryAwb = createAsyncThunk(
  'orders/retryAwb',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await orderAPI.retryAwb(id);
      return response.data.data || response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to assign a courier');
    }
  }
);

const ordersSlice = createSlice({
  name: 'orders',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchOrders.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchOrders.fulfilled, (state, action) => {
        state.loading = false;
        state.items = Array.isArray(action.payload) ? action.payload : [];
      })
      .addCase(fetchOrders.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchOrderById.fulfilled, (state, action) => {
        const index = state.items.findIndex(o => o._id === action.payload._id);
        if (index !== -1) {
          state.items[index] = action.payload;
        } else {
          state.items.push(action.payload);
        }
      })
      .addCase(updateOrderStatus.fulfilled, (state, action) => {
        const index = state.items.findIndex(o => o._id === action.payload._id);
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      })
      .addCase(createOrderShipment.fulfilled, (state, action) => {
        const index = state.items.findIndex(o => o._id === action.payload._id);
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      })
      .addCase(retryAwb.fulfilled, (state, action) => {
        const index = state.items.findIndex(o => o._id === action.payload._id);
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      });
  },
});

export default ordersSlice.reducer;
