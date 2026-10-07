import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { sellerProfileAPI } from '../../services/endpoints';
import { login, logout, register } from './authSlice';
import type {
  SellerProfile,
  OnboardingProgress,
  ProfileSectionsUpdate,
  PickupLocationInput,
  DocumentType,
} from '../../types/onboarding';

interface OnboardingState {
  profile: SellerProfile | null;
  progress: OnboardingProgress | null;
  loading: boolean; // initial fetch
  saving: boolean; // any mutation
  uploading: DocumentType | null;
  error: string | null;
  fieldErrors: Record<string, string>; // server-side Joi errors keyed by "section.field"
  loaded: boolean;
}

const initialState: OnboardingState = {
  profile: null,
  progress: null,
  loading: false,
  saving: false,
  uploading: null,
  error: null,
  fieldErrors: {},
  loaded: false,
};

type ProfilePayload = { profile: SellerProfile; progress: OnboardingProgress };

const extractError = (error: any) => {
  const data = error?.response?.data;
  const fieldErrors: Record<string, string> = {};
  if (Array.isArray(data?.errors)) {
    data.errors.forEach((e: { field: string; message: string }) => {
      fieldErrors[e.field] = e.message;
    });
  }
  return {
    message: data?.message || error?.message || 'Something went wrong',
    fieldErrors,
  };
};

export const fetchOnboarding = createAsyncThunk<ProfilePayload, void, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.get();
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const saveSections = createAsyncThunk<ProfilePayload, ProfileSectionsUpdate, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/saveSections',
  async (sections, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.update(sections);
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const addPickupLocation = createAsyncThunk<ProfilePayload, PickupLocationInput, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/addLocation',
  async (data, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.addLocation(data);
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const updatePickupLocation = createAsyncThunk<
  ProfilePayload,
  { locationId: string; data: Partial<PickupLocationInput> },
  { rejectValue: ReturnType<typeof extractError> }
>('onboarding/updateLocation', async ({ locationId, data }, { rejectWithValue }) => {
  try {
    const res = await sellerProfileAPI.updateLocation(locationId, data);
    return res.data.data as ProfilePayload;
  } catch (error: any) {
    return rejectWithValue(extractError(error));
  }
});

export const deletePickupLocation = createAsyncThunk<ProfilePayload, string, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/deleteLocation',
  async (locationId, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.deleteLocation(locationId);
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const uploadDocument = createAsyncThunk<
  ProfilePayload,
  { type: DocumentType; file: File },
  { rejectValue: ReturnType<typeof extractError> & { type: DocumentType } }
>('onboarding/uploadDocument', async ({ type, file }, { rejectWithValue }) => {
  try {
    const res = await sellerProfileAPI.uploadDocument(type, file);
    return res.data.data as ProfilePayload;
  } catch (error: any) {
    return rejectWithValue({ ...extractError(error), type });
  }
});

export const deleteDocument = createAsyncThunk<ProfilePayload, DocumentType, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/deleteDocument',
  async (type, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.deleteDocument(type);
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

export const submitOnboarding = createAsyncThunk<ProfilePayload, void, { rejectValue: ReturnType<typeof extractError> }>(
  'onboarding/submit',
  async (_, { rejectWithValue }) => {
    try {
      const res = await sellerProfileAPI.submit();
      return res.data.data as ProfilePayload;
    } catch (error: any) {
      return rejectWithValue(extractError(error));
    }
  },
);

const applyPayload = (state: OnboardingState, payload: ProfilePayload) => {
  state.profile = payload.profile;
  state.progress = payload.progress;
  state.saving = false;
  state.uploading = null;
  state.error = null;
  state.fieldErrors = {};
  state.loaded = true;
};

const onboardingSlice = createSlice({
  name: 'onboarding',
  initialState,
  reducers: {
    clearOnboardingError: (state) => {
      state.error = null;
      state.fieldErrors = {};
    },
    resetOnboarding: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      // a different seller may sign in — never show stale onboarding data
      .addCase(logout.fulfilled, () => initialState)
      .addCase(login.fulfilled, () => initialState)
      .addCase(register.fulfilled, () => initialState)
      .addCase(fetchOnboarding.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchOnboarding.fulfilled, (state, action) => {
        state.loading = false;
        applyPayload(state, action.payload);
      })
      .addCase(fetchOnboarding.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Failed to load onboarding';
      });

    // Generic handling for all mutations
    const mutations: any[] = [
      saveSections,
      addPickupLocation,
      updatePickupLocation,
      deletePickupLocation,
      uploadDocument,
      deleteDocument,
      submitOnboarding,
    ];
    mutations.forEach((thunk) => {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.saving = true;
          state.error = null;
          state.fieldErrors = {};
          if (thunk === uploadDocument) {
            state.uploading = (action.meta.arg as { type: DocumentType }).type;
          }
        })
        .addCase(thunk.fulfilled, (state, action) => {
          applyPayload(state, action.payload as ProfilePayload);
        })
        .addCase(thunk.rejected, (state, action) => {
          state.saving = false;
          state.uploading = null;
          const payload = action.payload as ReturnType<typeof extractError> | undefined;
          state.error = payload?.message || action.error.message || 'Request failed';
          state.fieldErrors = payload?.fieldErrors || {};
        });
    });
  },
});

export const { clearOnboardingError, resetOnboarding } = onboardingSlice.actions;
export default onboardingSlice.reducer;
