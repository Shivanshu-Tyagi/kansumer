import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { settingsAPI } from '../../services/api';

export interface PlatformSettings {
  _id: string;
  settlementCycleDays: number;
  complaintSlaHours: number;
  ticketFirstResponseHours?: number;
  returnResponseHours: number;
  refundResponseHours: number;
  slaViolationsBeforeAdminAlert: number;
  slaViolationsBeforeFlag: number;
  supportEmail?: string;
  updatedBy?: string;
  updatedAt: string;
}

interface SettingsState {
  settings: PlatformSettings | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: SettingsState = {
  settings: null,
  loading: false,
  saving: false,
  error: null,
};

export const fetchSettings = createAsyncThunk(
  'settings/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const response = await settingsAPI.get();
      return response.data.data as PlatformSettings;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch settings');
    }
  }
);

export const updateSettings = createAsyncThunk(
  'settings/update',
  async (updates: { settlementCycleDays?: number; complaintSlaHours?: number; ticketFirstResponseHours?: number; returnResponseHours?: number; refundResponseHours?: number; slaViolationsBeforeAdminAlert?: number; slaViolationsBeforeFlag?: number; supportEmail?: string }, { rejectWithValue }) => {
    try {
      const response = await settingsAPI.update(updates);
      return response.data.data as PlatformSettings;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update settings');
    }
  }
);

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSettings.fulfilled, (state, action) => {
        state.loading = false;
        state.settings = action.payload;
      })
      .addCase(fetchSettings.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(updateSettings.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(updateSettings.fulfilled, (state, action) => {
        state.saving = false;
        state.settings = action.payload;
      })
      .addCase(updateSettings.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload as string;
      });
  },
});

export default settingsSlice.reducer;
