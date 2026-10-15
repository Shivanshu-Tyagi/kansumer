import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { complaintsAPI } from '../../services/api';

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
  seller: { _id: string; name: string; businessName?: string; email: string };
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

export const fetchAllComplaints = createAsyncThunk(
  'adminComplaints/fetchAll',
  async (params: any, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.getAll(params);
      return response.data.complaints as Complaint[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch complaints');
    }
  }
);

export const addComplaintMessage = createAsyncThunk(
  'adminComplaints/addMessage',
  async ({ id, message }: { id: string; message: string }, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.addMessage(id, message);
      return response.data.data as Complaint;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to send message');
    }
  }
);

export const escalateComplaint = createAsyncThunk(
  'adminComplaints/escalate',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await complaintsAPI.escalate(id);
      return response.data.data as Complaint;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to escalate complaint');
    }
  }
);

export const resolveComplaint = createAsyncThunk(
  'adminComplaints/resolve',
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
  name: 'adminComplaints',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAllComplaints.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAllComplaints.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchAllComplaints.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(addComplaintMessage.fulfilled, (state, action) => {
        const index = state.items.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(escalateComplaint.fulfilled, (state, action) => {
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
