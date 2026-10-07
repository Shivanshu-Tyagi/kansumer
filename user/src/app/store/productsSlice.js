import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { productsAPI } from '../services/api';

// Async thunks
export const fetchProducts = createAsyncThunk(
  'products/fetchAll',
  // `append` is UI-only metadata (read back via action.meta.arg.append in
  // the reducer below to decide replace-vs-append) — stripped here so it's
  // never sent to the backend as a query param.
  async ({ append, ...apiParams } = {}, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getAll(apiParams);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch products');
    }
  }
);

export const fetchProductById = createAsyncThunk(
  'products/fetchById',
  async (id, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getById(id);
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch product');
    }
  }
);

export const fetchCategories = createAsyncThunk(
  'products/fetchCategories',
  async (_, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getCategories();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch categories');
    }
  }
);

export const fetchBrands = createAsyncThunk(
  'products/fetchBrands',
  async (_, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getBrands();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch brands');
    }
  }
);

export const fetchFeaturedProducts = createAsyncThunk(
  'products/fetchFeatured',
  async (_, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getFeatured();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch featured products');
    }
  }
);

export const fetchNewArrivals = createAsyncThunk(
  'products/fetchNewArrivals',
  async (_, { rejectWithValue }) => {
    try {
      const response = await productsAPI.getNewArrivals();
      return response.data.data || response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch new arrivals');
    }
  }
);

// Initial state
const initialState = {
  products: [],
  currentProduct: null,
  categories: [],
  brands: [],
  featuredProducts: [],
  newArrivals: [],
  loading: false,
  loadingMore: false,
  error: null,
  filters: {
    category: '',
    minPrice: 0,
    maxPrice: 10000,
    rating: 0,
    searchQuery: '',
  },
  sortBy: 'newest', // newest, price-low, price-high, rating
  pagination: {
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 0,
  },
};

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    setFilters: (state, action) => {
      state.filters = { ...state.filters, ...action.payload };
      state.pagination.page = 1; // Reset to first page on filter change
    },
    setSortBy: (state, action) => {
      state.sortBy = action.payload;
    },
    setPage: (state, action) => {
      state.pagination.page = action.payload;
    },
    clearFilters: (state) => {
      state.filters = {
        category: '',
        minPrice: 0,
        maxPrice: 10000,
        rating: 0,
        searchQuery: '',
      };
      state.pagination.page = 1;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Products
      .addCase(fetchProducts.pending, (state, action) => {
        state.error = null;
        // Loading more (appending page 2+) keeps the existing grid on
        // screen with just the "Load more" button showing a spinner,
        // rather than blanking the whole grid like a fresh filter/search does.
        if (action.meta.arg?.append) {
          state.loadingMore = true;
        } else {
          state.loading = true;
        }
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.loadingMore = false;
        const incoming = action.payload.products || action.payload;
        state.products = action.meta.arg?.append ? [...state.products, ...incoming] : incoming;
        // Backend's real shape is { products, pagination: { total, page, pages, limit } }
        // (see backend/services/productService.js getProducts) — this used
        // to read action.payload.total/.totalPages directly, which never
        // existed on the actual response, so pagination state was always
        // wrong (NaN totalPages) regardless of what the UI did with it.
        const pag = action.payload.pagination || {};
        state.pagination = {
          ...state.pagination,
          page: pag.page || 1,
          total: pag.total ?? incoming.length,
          totalPages: pag.pages ?? Math.ceil((pag.total ?? incoming.length) / state.pagination.limit),
        };
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.loadingMore = false;
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Product by ID
      .addCase(fetchProductById.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchProductById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentProduct = action.payload;
      })
      .addCase(fetchProductById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Categories
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;
        state.categories = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Brands
      .addCase(fetchBrands.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchBrands.fulfilled, (state, action) => {
        state.loading = false;
        state.brands = action.payload;
      })
      .addCase(fetchBrands.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Featured Products — previously had no .rejected case at all,
      // so a failure here left featuredProducts empty with zero trace in
      // state; HomePage couldn't tell "genuinely no featured products" from
      // "the request failed" and always rendered the same empty state.
      .addCase(fetchFeaturedProducts.fulfilled, (state, action) => {
        state.featuredProducts = action.payload;
      })
      .addCase(fetchFeaturedProducts.rejected, (state, action) => {
        state.error = action.payload;
      })
      // Fetch New Arrivals — same gap.
      .addCase(fetchNewArrivals.fulfilled, (state, action) => {
        state.newArrivals = action.payload;
      })
      .addCase(fetchNewArrivals.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { setFilters, setSortBy, setPage, clearFilters, clearError } = productsSlice.actions;
export default productsSlice.reducer;
