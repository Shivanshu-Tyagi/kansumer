import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { complaintsAPI } from '../services/api';

// Unlike returns, complaints are a real two-way thread the customer can
// participate in — this slice mutates (submitComplaint, addComplaintMessage)
// as well as reads, matching what seller/admin's complaintsSlice already do.
export const fetchMyComplaints = createAsyncThunk(
  'complaints/fetchMine',
  async (_, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.getAll();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch complaints');
    }
  }
);

export const fetchComplaintById = createAsyncThunk(
  'complaints/fetchById',
  async (id, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.getById(id);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch complaint');
    }
  }
);

export const submitComplaint = createAsyncThunk(
  'complaints/submit',
  async ({ sellerOrderId, category, description }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.create(sellerOrderId, category, description);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to submit complaint');
    }
  }
);

export const addComplaintMessage = createAsyncThunk(
  'complaints/addMessage',
  async ({ id, message }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.addMessage(id, message);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to send message');
    }
  }
);

export const reopenComplaint = createAsyncThunk(
  'complaints/reopen',
  async ({ id, reason }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.reopen(id, reason);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to reopen complaint');
    }
  }
);

const initialState = {
  items: [],
  current: null,
  loading: false,
  error: null,
};

const upsert = (state, complaint) => {
  const index = state.items.findIndex((c) => c._id === complaint._id);
  if (index !== -1) state.items[index] = complaint;
  else state.items.unshift(complaint);
  if (state.current?._id === complaint._id) state.current = complaint;
};

const complaintsSlice = createSlice({
  name: 'complaints',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearCurrentComplaint: (state) => {
      state.current = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyComplaints.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyComplaints.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchMyComplaints.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchComplaintById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchComplaintById.fulfilled, (state, action) => {
        state.loading = false;
        state.current = action.payload;
      })
      .addCase(fetchComplaintById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(submitComplaint.fulfilled, (state, action) => {
        upsert(state, action.payload);
      })
      .addCase(addComplaintMessage.fulfilled, (state, action) => {
        upsert(state, action.payload);
      })
      .addCase(reopenComplaint.fulfilled, (state, action) => {
        upsert(state, action.payload);
      });
  },
});

export const { clearError, clearCurrentComplaint } = complaintsSlice.actions;
export default complaintsSlice.reducer;
