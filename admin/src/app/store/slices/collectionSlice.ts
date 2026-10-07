import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { collectionAPI } from '../../services/api';

export type CollectionEntityType = 'product' | 'brand';
export type CollectionType = 'manual' | 'rule';

export interface CollectionRule {
  category?: string;
  isFeatured?: boolean;
  editorsPick?: boolean;
  isCurated?: boolean;
  sort?: 'newest';
  limit?: number;
}

export interface Collection {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  entityType: CollectionEntityType;
  type: CollectionType;
  products: string[];
  brands: string[];
  rule: CollectionRule;
  displayOrder: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
}

interface CollectionState {
  collections: Collection[];
  loading: boolean;
  error: string | null;
}

const initialState: CollectionState = {
  collections: [],
  loading: false,
  error: null,
};

export const fetchCollections = createAsyncThunk(
  'collection/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const response = await collectionAPI.getAll();
      return response.data.data as Collection[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch collections');
    }
  },
);

export const createCollectionThunk = createAsyncThunk(
  'collection/create',
  async (data: Partial<Collection>, { rejectWithValue }) => {
    try {
      const response = await collectionAPI.create(data);
      return response.data.data as Collection;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create collection');
    }
  },
);

export const updateCollectionThunk = createAsyncThunk(
  'collection/update',
  async ({ id, data }: { id: string; data: Partial<Collection> }, { rejectWithValue }) => {
    try {
      const response = await collectionAPI.update(id, data);
      return response.data.data as Collection;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update collection');
    }
  },
);

export const deleteCollectionThunk = createAsyncThunk(
  'collection/delete',
  async (id: string, { rejectWithValue }) => {
    try {
      await collectionAPI.delete(id);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete collection');
    }
  },
);

export const reorderCollectionsThunk = createAsyncThunk(
  'collection/reorder',
  async (orderedIds: string[], { rejectWithValue }) => {
    try {
      const response = await collectionAPI.reorder(orderedIds);
      return response.data.data as Collection[];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to reorder collections');
    }
  },
);

const collectionSlice = createSlice({
  name: 'collection',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCollections.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCollections.fulfilled, (state, action) => {
        state.loading = false;
        state.collections = action.payload;
      })
      .addCase(fetchCollections.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(createCollectionThunk.fulfilled, (state, action) => {
        state.collections.push(action.payload);
      })
      .addCase(updateCollectionThunk.fulfilled, (state, action) => {
        const index = state.collections.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.collections[index] = action.payload;
      })
      .addCase(deleteCollectionThunk.fulfilled, (state, action) => {
        state.collections = state.collections.filter((c) => c._id !== action.payload);
      })
      .addCase(reorderCollectionsThunk.fulfilled, (state, action) => {
        state.collections = action.payload;
      });
  },
});

export default collectionSlice.reducer;
