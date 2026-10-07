import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { categoryAPI } from '../../services/api';

export interface CategorySummary {
  category: string;
  productCount: number;
  subcategories: { name: string; productCount: number }[];
}

interface CategoryState {
  categories: CategorySummary[];
  loading: boolean;
  error: string | null;
}

const initialState: CategoryState = { categories: [], loading: false, error: null };

export const fetchCategories = createAsyncThunk(
  'category/fetchSummary',
  async (_, { rejectWithValue }) => {
    try {
      const response = await categoryAPI.getSummary();
      return response.data.data as CategorySummary[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch categories');
    }
  }
);

const categorySlice = createSlice({
  name: 'category',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;
        state.categories = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export default categorySlice.reducer;
