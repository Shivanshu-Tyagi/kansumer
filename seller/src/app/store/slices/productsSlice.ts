import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { productAPI } from '../../services/endpoints';

export interface Product {
  _id: string;
  title: string;
  brand: string;
  shortDescription: string;
  longDescription: string;
  category: string;
  subcategory?: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  cost?: number;
  stock: number;
  weight?: number;
  images: string[];
  isActive: boolean;
  isFeatured: boolean;
  seller: string;
  createdAt: string;
  updatedAt: string;
}

interface ProductsState {
  items: Product[];
  loading: boolean;
  error: string | null;
}

const initialState: ProductsState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchProducts = createAsyncThunk(
  'products/fetchProducts',
  async (params?: { search?: string; category?: string; isActive?: string; page?: number; limit?: number }) => {
    const response = await productAPI.getAll(params);
    console.log('API Response:', response);
    return response.data.products || response.data;
  }
);

// The server explains exactly what's wrong (MRP missing, price above MRP …) — pass that
// through instead of letting the thunk collapse it into a generic failure.
const reasonFrom = (error: any, fallback: string): string => {
  const data = error?.response?.data;
  const detail = data?.errors?.map((e: any) => e.message).join(' ');
  return detail || data?.message || fallback;
};

export const addProduct = createAsyncThunk('products/addProduct', async (product: Partial<Product>, { rejectWithValue }) => {
  try {
    const response = await productAPI.create(product);
    return response.data.data;
  } catch (error: any) {
    return rejectWithValue(reasonFrom(error, 'Failed to add product'));
  }
});

export const updateProduct = createAsyncThunk('products/updateProduct', async ({ id, data }: { id: string; data: Partial<Product> }, { rejectWithValue }) => {
  try {
    const response = await productAPI.update(id, data);
    return response.data.data;
  } catch (error: any) {
    return rejectWithValue(reasonFrom(error, 'Failed to update product'));
  }
});

export const deleteProduct = createAsyncThunk('products/deleteProduct', async (id: string) => {
  await productAPI.delete(id);
  return id;
});

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    updateProductStock: (state, action: PayloadAction<{ id: string; stock: number }>) => {
      const product = state.items.find(p => p._id === action.payload.id);
      if (product) {
        product.stock = action.payload.stock;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch products';
      })
      .addCase(addProduct.fulfilled, (state, action) => {
        state.items.unshift(action.payload);
      })
      .addCase(updateProduct.fulfilled, (state, action) => {
        const index = state.items.findIndex(p => p._id === action.payload._id);
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      })
      .addCase(deleteProduct.fulfilled, (state, action) => {
        state.items = state.items.filter(p => p._id !== action.payload);
      });
  },
});

export const { updateProductStock } = productsSlice.actions;
export default productsSlice.reducer;