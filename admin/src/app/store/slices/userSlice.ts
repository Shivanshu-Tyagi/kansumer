import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { userAPI, reviewAPI } from '../../services/api';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  phone?: string;
  address?: any;
}

interface UserState {
  users: User[];
  reviews: any[];
  loading: boolean;
  error: string | null;
  reviewsLoading: boolean;
  reviewsError: string | null;
}

const initialState: UserState = {
  users: [],
  reviews: [],
  loading: false,
  error: null,
  reviewsLoading: false,
  reviewsError: null,
};

export const fetchUsers = createAsyncThunk(
  'user/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const response = await userAPI.getAll();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch users');
    }
  }
);

export const updateUserStatusThunk = createAsyncThunk(
  'user/updateStatus',
  async ({ id, status }: { id: string, status: string }, { rejectWithValue }) => {
    try {
      const response = await userAPI.updateStatus(id, status);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update user status');
    }
  }
);

export const fetchReviews = createAsyncThunk(
  'user/fetchReviews',
  async (_, { rejectWithValue }) => {
    try {
      const response = await reviewAPI.getAll();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch reviews');
    }
  }
);

export const updateReviewStatusThunk = createAsyncThunk(
  'user/updateReviewStatus',
  async ({ id, status }: { id: string, status: string }, { rejectWithValue }) => {
    try {
      const response = await reviewAPI.updateStatus(id, status);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update review status');
    }
  }
);

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchUsers.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.loading = false;
        state.users = action.payload;
      })
      .addCase(updateUserStatusThunk.fulfilled, (state, action) => {
        const index = state.users.findIndex(u => u._id === action.payload._id);
        if (index !== -1) state.users[index] = action.payload;
      })
      .addCase(fetchReviews.pending, (state) => {
        state.reviewsLoading = true;
        state.reviewsError = null;
      })
      .addCase(fetchReviews.fulfilled, (state, action) => {
        state.reviewsLoading = false;
        state.reviews = action.payload;
      })
      .addCase(fetchReviews.rejected, (state, action) => {
        state.reviewsLoading = false;
        state.reviewsError = action.payload as string;
      })
      .addCase(updateReviewStatusThunk.fulfilled, (state, action) => {
        const index = state.reviews.findIndex(r => r._id === action.payload._id);
        if (index !== -1) state.reviews[index] = action.payload;
      });
  },
});

export default userSlice.reducer;
