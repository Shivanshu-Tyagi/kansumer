import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { brandLeadAPI } from '../../services/api';

export type BrandLeadStatus =
  | 'lead' | 'contacted' | 'interested' | 'negotiation' | 'agreement'
  | 'documents_pending' | 'verification' | 'approved' | 'rejected' | 'live';

export const PIPELINE_STATUSES: BrandLeadStatus[] = [
  'lead', 'contacted', 'interested', 'negotiation', 'agreement',
  'documents_pending', 'verification', 'approved', 'rejected', 'live',
];

export interface BrandLead {
  _id: string;
  brandName: string;
  category?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  potential: 'low' | 'medium' | 'high';
  priority: 'low' | 'medium' | 'high';
  status: BrandLeadStatus;
  notes?: string;
  linkedBrand?: { _id: string; name: string; slug: string } | null;
  createdAt?: string;
}

interface BrandLeadState {
  leads: BrandLead[];
  loading: boolean;
  error: string | null;
}

const initialState: BrandLeadState = {
  leads: [],
  loading: false,
  error: null,
};

export const fetchBrandLeads = createAsyncThunk(
  'brandLead/fetchAll',
  async (status: string | undefined, { rejectWithValue }) => {
    try {
      const response = await brandLeadAPI.getAll(status);
      return response.data.data as BrandLead[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch brand leads');
    }
  },
);

export const createBrandLeadThunk = createAsyncThunk(
  'brandLead/create',
  async (data: Partial<BrandLead>, { rejectWithValue }) => {
    try {
      const response = await brandLeadAPI.create(data);
      return response.data.data as BrandLead;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create brand lead');
    }
  },
);

export const updateBrandLeadThunk = createAsyncThunk(
  'brandLead/update',
  async ({ id, data }: { id: string; data: Partial<BrandLead> }, { rejectWithValue }) => {
    try {
      const response = await brandLeadAPI.update(id, data);
      return response.data.data as BrandLead;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update brand lead');
    }
  },
);

export const updateBrandLeadStatusThunk = createAsyncThunk(
  'brandLead/updateStatus',
  async ({ id, status }: { id: string; status: BrandLeadStatus }, { rejectWithValue }) => {
    try {
      const response = await brandLeadAPI.updateStatus(id, status);
      return response.data.data as BrandLead;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update status');
    }
  },
);

export const linkBrandLeadThunk = createAsyncThunk(
  'brandLead/link',
  async ({ id, brandId }: { id: string; brandId: string }, { rejectWithValue }) => {
    try {
      const response = await brandLeadAPI.link(id, brandId);
      return response.data.data as BrandLead;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to link brand lead');
    }
  },
);

export const deleteBrandLeadThunk = createAsyncThunk(
  'brandLead/delete',
  async (id: string, { rejectWithValue }) => {
    try {
      await brandLeadAPI.delete(id);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete brand lead');
    }
  },
);

const brandLeadSlice = createSlice({
  name: 'brandLead',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchBrandLeads.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBrandLeads.fulfilled, (state, action) => {
        state.loading = false;
        state.leads = action.payload;
      })
      .addCase(fetchBrandLeads.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(createBrandLeadThunk.fulfilled, (state, action) => {
        state.leads.unshift(action.payload);
      })
      .addCase(updateBrandLeadThunk.fulfilled, (state, action) => {
        const index = state.leads.findIndex((l) => l._id === action.payload._id);
        if (index !== -1) state.leads[index] = action.payload;
      })
      .addCase(updateBrandLeadStatusThunk.fulfilled, (state, action) => {
        const index = state.leads.findIndex((l) => l._id === action.payload._id);
        if (index !== -1) state.leads[index] = action.payload;
      })
      .addCase(linkBrandLeadThunk.fulfilled, (state, action) => {
        const index = state.leads.findIndex((l) => l._id === action.payload._id);
        if (index !== -1) state.leads[index] = action.payload;
      })
      .addCase(deleteBrandLeadThunk.fulfilled, (state, action) => {
        state.leads = state.leads.filter((l) => l._id !== action.payload);
      });
  },
});

export default brandLeadSlice.reducer;
