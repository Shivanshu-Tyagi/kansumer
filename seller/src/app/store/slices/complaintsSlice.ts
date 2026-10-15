import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { complaintsAPI } from '../../services/endpoints';

export interface ComplaintMessage {
  _id: string;
  authorType: 'customer' | 'seller' | 'admin';
  message: string;
  createdAt: string;
}

export interface Complaint {
  _id: string;
  order: { _id: string; orderNumber: string };
  customer: { _id: string; name: string; email: string };
  category: string;
  description: string;
  status: 'open' | 'escalated' | 'resolved';
  messages: ComplaintMessage[];
  resolution?: string;
  resolvedAt?: string;
  reopenCount?: number;
  isOverdue: boolean;
  createdAt: string;
}

interface ComplaintsState {
  items: Complaint[];
  loading: boolean;
  error: string | null;
}

const initialState: ComplaintsState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchComplaints = createAsyncThunk('complaints/fetchMine', async (_, { rejectWithValue }) => {
  try {
    const response = await complaintsAPI.getMine();
    return response.data.data as Complaint[];
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch complaints');
  }
});

export const addComplaintMessage = createAsyncThunk(
  'complaints/addMessage',
  async ({ id, message }: { id: string; message: string }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.addMessage(id, message);
      return response.data.data as Complaint;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to send message');
    }
  }
);

export const resolveComplaint = createAsyncThunk(
  'complaints/resolve',
  async ({ id, resolution }: { id: string; resolution?: string }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.resolve(id, resolution);
      return response.data.data as Complaint;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to resolve complaint');
    }
  }
);

const complaintsSlice = createSlice({
  name: 'complaints',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchComplaints.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchComplaints.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchComplaints.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(addComplaintMessage.fulfilled, (state, action) => {
        const index = state.items.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(resolveComplaint.fulfilled, (state, action) => {
        const index = state.items.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      });
  },
});

export default complaintsSlice.reducer;
