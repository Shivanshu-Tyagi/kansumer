import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { settingsAPI } from '../../services/endpoints';

export interface ShopSettings {
  shopName: string;
  shopDescription: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
}

export interface BankDetails {
  accountHolderName: string;
  accountNumber: string;
  bankName: string;
  ifscCode: string;
}

interface SettingsState {
  shop: ShopSettings | null;
  bank: BankDetails | null;
  loading: boolean;
  error: string | null;
}

const initialState: SettingsState = {
  shop: null,
  bank: null,
  loading: false,
  error: null,
};

export const fetchSettings = createAsyncThunk('settings/fetchSettings', async () => {
  const response = await settingsAPI.getSettings();
  return response.data;
});

export const updateShopSettings = createAsyncThunk('settings/updateShop', async (data: ShopSettings) => {
  const response = await settingsAPI.updateShop(data);
  return response.data;
});

export const updateBankDetails = createAsyncThunk('settings/updateBank', async (data: BankDetails) => {
  const response = await settingsAPI.updateBank(data);
  return response.data;
});

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSettings.fulfilled, (state, action) => {
        state.loading = false;
        state.shop = action.payload.shop;
        state.bank = action.payload.bank;
      })
      .addCase(fetchSettings.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch settings';
      })
      .addCase(updateShopSettings.fulfilled, (state, action) => {
        state.shop = action.payload;
      })
      .addCase(updateBankDetails.fulfilled, (state, action) => {
        state.bank = action.payload;
      });
  },
});

export default settingsSlice.reducer;