import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { couponAPI } from '../../services/endpoints';

export interface Coupon {
  _id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number;
  startsAt: string;
  expiresAt: string;
  usageLimit: number;
  usedCount: number;
  perUserLimit: number;
  isActive: boolean;
  createdAt: string;
}

interface CouponsState {
  items: Coupon[];
  loading: boolean;
  error: string | null;
}

const initialState: CouponsState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchCoupons = createAsyncThunk('coupons/fetchMine', async (_, { rejectWithValue }) => {
  try {
    const response = await couponAPI.getMine();
    return response.data.data as Coupon[];
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch coupons');
  }
});

export const createCoupon = createAsyncThunk(
  'coupons/create',
  async (data: Parameters<typeof couponAPI.create>[0], { rejectWithValue }) => {
    try {
      const response = await couponAPI.create(data);
      return response.data.data as Coupon;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create coupon');
    }
  }
);

export const toggleCoupon = createAsyncThunk(
  'coupons/toggle',
  async ({ id, isActive }: { id: string; isActive: boolean }, { rejectWithValue }) => {
    try {
      const response = await couponAPI.update(id, { isActive });
      return response.data.data as Coupon;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update coupon');
    }
  }
);

export const deleteCoupon = createAsyncThunk(
  'coupons/delete',
  async (id: string, { rejectWithValue }) => {
    try {
      await couponAPI.remove(id);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete coupon');
    }
  }
);

const couponsSlice = createSlice({
  name: 'coupons',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCoupons.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCoupons.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchCoupons.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(createCoupon.fulfilled, (state, action) => {
        state.items.unshift(action.payload);
      })
      .addCase(toggleCoupon.fulfilled, (state, action) => {
        const index = state.items.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(deleteCoupon.fulfilled, (state, action) => {
        state.items = state.items.filter((c) => c._id !== action.payload);
      });
  },
});

export default couponsSlice.reducer;
