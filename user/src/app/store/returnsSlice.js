import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { returnsAPI } from '../services/api';

// Read-only slice — a customer never mutates a return case directly, only
// requests one (see ordersSlice.returnOrder) and watches its progress here.
export const fetchMyReturns = createAsyncThunk(
  'returns/fetchMine',
  async (_, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.getMine();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch returns');
    }
  }
);

export const fetchReturnById = createAsyncThunk(
  'returns/fetchById',
  async (id, { rejectWithValue }) => {
    try {
      const response = await returnsAPI.getById(id);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch return');
    }
  }
);

const initialState = {
  items: [],
  current: null,
  loading: false,
  error: null,
};

const returnsSlice = createSlice({
  name: 'returns',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearCurrentReturn: (state) => {
      state.current = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyReturns.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyReturns.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchMyReturns.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchReturnById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchReturnById.fulfilled, (state, action) => {
        state.loading = false;
        state.current = action.payload;
      })
      .addCase(fetchReturnById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearError, clearCurrentReturn } = returnsSlice.actions;
export default returnsSlice.reducer;
