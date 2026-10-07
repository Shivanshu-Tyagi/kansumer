import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { taxAPI } from '../../services/api';

export interface TaxRule {
  _id: string;
  name: string;
  type: 'VAT' | 'GST' | 'Sales Tax';
  rate: number;
  region: string;
  applicableOn: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

interface TaxState {
  taxRules: TaxRule[];
  loading: boolean;
  error: string | null;
}

const initialState: TaxState = {
  taxRules: [],
  loading: false,
  error: null,
};

export const fetchTaxRules = createAsyncThunk(
  'tax/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const response = await taxAPI.getAll();
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch tax rules');
    }
  }
);

export const addTaxRuleThunk = createAsyncThunk(
  'tax/add',
  async (rule: any, { rejectWithValue }) => {
    try {
      const response = await taxAPI.create(rule);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to add tax rule');
    }
  }
);

export const deleteTaxRuleThunk = createAsyncThunk(
  'tax/delete',
  async (id: string, { rejectWithValue }) => {
    try {
      await taxAPI.deleteRule(id);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete tax rule');
    }
  }
);

const taxSlice = createSlice({
  name: 'tax',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTaxRules.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchTaxRules.fulfilled, (state, action) => {
        state.loading = false;
        state.taxRules = action.payload;
      })
      .addCase(addTaxRuleThunk.fulfilled, (state, action) => {
        state.taxRules.unshift(action.payload);
      })
      .addCase(deleteTaxRuleThunk.fulfilled, (state, action) => {
        state.taxRules = state.taxRules.filter(r => r._id !== action.payload);
      });
  },
});

export default taxSlice.reducer;
