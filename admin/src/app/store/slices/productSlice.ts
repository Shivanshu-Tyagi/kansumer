import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { productAPI } from '../../services/api';

export interface Product {
  _id: string;
  title: string;
  sku: string;
  price: number;
  seller: any;
  category: string;
  brand: { _id: string; name: string; slug: string; logo?: string; verificationStatus: string } | null;
  stock: number;
  status: 'pending' | 'approved' | 'rejected' | 'blocked';
  rejectionReason?: string;
  createdAt: string;
  images: string[];
}

interface ProductState {
  products: Product[];
  loading: boolean;
  error: string | null;
}

const initialState: ProductState = {
  products: [],
  loading: false,
  error: null,
};

export const fetchProducts = createAsyncThunk(
  'product/fetchAll',
  async (params: any, { rejectWithValue }) => {
    try {
      const response = await productAPI.getAll(params);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch products');
    }
  }
);

export const updateProductStatusThunk = createAsyncThunk(
  'product/updateStatus',
  async ({ id, status, reason }: { id: string, status: string, reason?: string }, { rejectWithValue }) => {
    try {
      const response = await productAPI.updateStatus(id, status, reason);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update status');
    }
  }
);

const productSlice = createSlice({
  name: 'product',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.products = action.payload.products || (Array.isArray(action.payload) ? action.payload : []);
      })
      .addCase(updateProductStatusThunk.fulfilled, (state, action) => {
        const index = state.products.findIndex(p => p._id === action.payload._id);
        if (index !== -1) state.products[index] = action.payload;
      });
  },
});

export default productSlice.reducer;
