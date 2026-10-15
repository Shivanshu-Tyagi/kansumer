import api from './api';
import type { ProfileSectionsUpdate, PickupLocationInput, DocumentType } from '../types/onboarding';
import {
  mockProducts,
  mockOrders,
  mockReviews,
  mockDashboardStats,
  mockRevenueData,
  mockShopSettings,
  mockBankDetails,
} from './mockData';

const USE_MOCK_DATA = false;

// Helper function to simulate API delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Auth API
export const authAPI = {
  changePassword: (currentPassword: string, newPassword: string) =>
    api.put('/auth/password', { currentPassword, newPassword }),
  register: async (data: { name: string; email: string; phone?: string; password: string; role: string }) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: { success: true, message: 'Registration successful' } };
    }
    return api.post('/auth/seller/register', data);
  },
  login: async (data: { email: string; password: string }) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { 
        data: { 
          token: 'mock_token_123',
          refreshToken: 'mock_refresh_123',
          user: { id: '1', name: 'Test Seller', email: data.email, role: 'seller' }
        } 
      };
    }
    return api.post('/auth/seller/login', data);
  },
  getProfile: async () => {
    if (USE_MOCK_DATA) {
      await delay(300);
      return { data: { id: '1', name: 'Test Seller', email: 'test@seller.com', role: 'seller' } };
    }
    return api.get('/auth/profile');
  },
  // Email verification (OTP) - seller portal endpoint enforces the seller role
  verifyEmail: async (email: string, otp: string) => api.post('/auth/seller/verify-email', { email, otp }),
  resendOtp: async (email: string) => api.post('/auth/resend-otp', { email }),
  // Forgot / reset password
  forgotPassword: async (email: string) => api.post('/auth/forgot-password', { email }),
  verifyResetOtp: async (email: string, otp: string) => api.post('/auth/verify-reset-otp', { email, otp }),
  resetPassword: async (resetToken: string, password: string, confirmPassword: string) =>
    api.post('/auth/reset-password', { resetToken, password, confirmPassword }),
};

// Dashboard API
export const dashboardAPI = {
  getStats: async () => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: mockDashboardStats };
    }
    return api.get('/seller/stats');
  },
  getRevenueData: async () => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: mockRevenueData };
    }
    return api.get('/seller/revenue');
  },
};

// Dispatch SLA compliance, cancellation/return/complaint rates — see
// backend services/sellerPerformanceService.js for exactly what each number means.
export const performanceAPI = {
  getMine: async () => api.get('/seller/performance'),
};

// Product API
export const productAPI = {
  moderationCounts: () => api.get('/products/moderation-counts'),
  bulkUpload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/products/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  getAll: async (params?: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: mockProducts };
    }
    return api.get('/products', { params });
  },
  getById: async (id: string) => {
    if (USE_MOCK_DATA) {
      await delay(300);
      const product = mockProducts.find(p => p.id === id);
      return { data: product };
    }
    return api.get(`/products/${id}`);
  },
  create: async (data: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      const newProduct = {
        id: Date.now().toString(),
        ...data,
        createdAt: new Date().toISOString(),
      };
      return { data: newProduct };
    }
    return api.post('/products', data);
  },
  update: async (id: string, data: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      const product = mockProducts.find(p => p.id === id);
      return { data: { ...product, ...data } };
    }
    return api.put(`/products/${id}`, data);
  },
  delete: async (id: string) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: { success: true } };
    }
    return api.delete(`/products/${id}`);
  },
};

// Order API — a seller only ever sees/acts on their own SellerOrder sub-orders,
// never the shared parent Order a multi-vendor checkout can span (see backend
// models/SellerOrder.js).
export const orderAPI = {
  getAll: async (params?: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: mockOrders };
    }
    return api.get('/seller-orders', { params });
  },
  getById: async (id: string) => {
    if (USE_MOCK_DATA) {
      await delay(300);
      const order = mockOrders.find(o => o.id === id);
      return { data: order };
    }
    return api.get(`/seller-orders/${id}`);
  },
  updateStatus: async (id: string, status: string) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      const order = mockOrders.find(o => o.id === id);
      return { data: { ...order, status, updatedAt: new Date().toISOString() } };
    }
    return api.patch(`/seller-orders/${id}/status`, { status });
  },
  createShipment: async (id: string, pickupLocationId?: string) =>
    api.post(`/seller-orders/${id}/shipment`, pickupLocationId ? { pickupLocationId } : {}),
  retryAwb: async (id: string) => api.post(`/seller-orders/${id}/retry-awb`),
  trackShipment: async (id: string) => api.get(`/seller-orders/${id}/track`),
};

// Returns API — incoming return requests against my sub-orders (see backend
// services/returnService.js). The refund itself is platform-controlled, not
// something a seller triggers — this only covers approve/reject + inspection.
export const returnsAPI = {
  getMine: async () => api.get('/seller/returns'),
  review: async (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    api.patch(`/seller/returns/${id}/review`, { decision, reason }),
  schedulePickup: async (id: string) => api.post(`/seller/returns/${id}/schedule-pickup`),
  advancePickupStatus: async (id: string, status: 'picked_up' | 'in_transit') =>
    api.patch(`/seller/returns/${id}/pickup-status`, { status }),
  markReceived: async (id: string, inspectionResult: 'pass' | 'fail', note?: string) =>
    api.patch(`/seller/returns/${id}/received`, { inspectionResult, note }),
};

// Complaints API — incoming complaints against my sub-orders, with a shared
// message thread (see backend services/complaintService.js). Escalation is
// admin-only; a seller resolves their own directly.
export const complaintsAPI = {
  getMine: async () => api.get('/seller/complaints'),
  getOne: async (id: string) => api.get(`/complaints/${id}`),
  addMessage: async (id: string, message: string) => api.post(`/complaints/${id}/messages`, { message }),
  resolve: async (id: string, resolution?: string) => api.patch(`/seller/complaints/${id}/resolve`, { resolution }),
};

// Support tickets — this seller asking the platform for help (always scoped to the caller's own tickets)
export const ticketsAPI = {
  list: async () => api.get('/seller/tickets'),
  create: async (data: { category: string; subject: string; description: string; priority?: string; relatedOrderId?: string; relatedProductId?: string }) => api.post('/seller/tickets', data),
  addMessage: async (id: string, message: string) => api.post(`/seller/tickets/${id}/messages`, { message }),
  close: async (id: string) => api.patch(`/seller/tickets/${id}/close`),
  reopen: async (id: string, reason: string) => api.post(`/seller/tickets/${id}/reopen`, { reason }),
};

// Review API — reviews left on this seller's own products only (admin
// moderates via the platform-wide /reviews endpoint, which a seller JWT
// cannot call)
export const reviewAPI = {
  getAll: async () => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data: mockReviews };
    }
    return api.get('/seller/reviews');
  },
};

// Settlement API — my ledger + payout history (see backend services/settlementService.js)
export const settlementAPI = {
  getMine: async () => api.get('/seller/settlement'),
};

// Brand profile API — separate from onboarding/KYC, its own verification gate
export const brandAPI = {
  list: async () => api.get('/seller/brands'),
  create: async (data: import('../types/brand').BrandInput) => api.post('/seller/brands', data),
  update: async (id: string, data: import('../types/brand').BrandInput) => api.put(`/seller/brands/${id}`, data),
  remove: async (id: string) => api.delete(`/seller/brands/${id}`),
  submit: async (id: string) => api.post(`/seller/brands/${id}/submit`),
  uploadLogo: async (id: string, file: File) => {
    const form = new FormData();
    form.append('image', file);
    return api.post(`/seller/brands/${id}/logo`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  uploadDocument: async (id: string, type: string, file: File) => {
    const form = new FormData();
    form.append('type', type);
    form.append('document', file);
    return api.post(`/seller/brands/${id}/documents`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  deleteDocument: async (id: string, type: string, file?: string) => api.delete(`/seller/brands/${id}/documents/${type}`, { params: file ? { file } : undefined }),
};

// Seller onboarding / KYC profile API
export const sellerProfileAPI = {
  get: async () => api.get('/seller/profile'),
  update: async (sections: ProfileSectionsUpdate) => api.put('/seller/profile', sections),
  submit: async () => api.post('/seller/profile/submit'),
  addLocation: async (data: PickupLocationInput) => api.post('/seller/profile/pickup-locations', data),
  updateLocation: async (locationId: string, data: Partial<PickupLocationInput>) =>
    api.put(`/seller/profile/pickup-locations/${locationId}`, data),
  deleteLocation: async (locationId: string) =>
    api.delete(`/seller/profile/pickup-locations/${locationId}`),
  uploadDocument: async (type: DocumentType, file: File) => {
    const formData = new FormData();
    formData.append('type', type);
    formData.append('document', file);
    return api.post('/seller/profile/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
  deleteDocument: async (type: DocumentType) => api.delete(`/seller/profile/documents/${type}`),
};

// Settings API — backed by the seller profile so Settings and Onboarding stay in sync
export const settingsAPI = {
  getSettings: async () => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return {
        data: {
          shop: mockShopSettings,
          bank: mockBankDetails,
        },
      };
    }
    const res = await sellerProfileAPI.get();
    const p = res.data.data.profile;
    const addr = p.registeredAddress || {};
    return {
      data: {
        shop: {
          shopName: p.business?.displayName || '',
          shopDescription: p.business?.description || '',
          contactEmail: p.contact?.email || '',
          contactPhone: p.contact?.mobile || '',
          address: [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
        },
        bank: {
          accountHolderName: p.bank?.accountHolderName || '',
          accountNumber: p.bank?.accountNumber || '',
          bankName: p.bank?.bankName || '',
          ifscCode: p.bank?.ifsc || '',
        },
      },
    };
  },
  updateShop: async (data: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data };
    }
    await sellerProfileAPI.update({
      business: { displayName: data.shopName, description: data.shopDescription },
      contact: { email: data.contactEmail, mobile: data.contactPhone },
    });
    return { data };
  },
  updateBank: async (data: any) => {
    if (USE_MOCK_DATA) {
      await delay(500);
      return { data };
    }
    await sellerProfileAPI.update({
      bank: {
        accountHolderName: data.accountHolderName,
        accountNumber: data.accountNumber,
        bankName: data.bankName,
        ifsc: data.ifscCode,
      },
    });
    return { data };
  },
};

// Upload API
export const uploadAPI = {
  multiple: async (files: File[]) => {
    const formData = new FormData();
    files.forEach(file => {
      formData.append('images', file);
    });
    return api.post('/upload/multiple', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
};

// Promotion API
// Coupons API — a seller's own promotions. `seller` is stamped server-side
// from the auth token, never sent from here (see backend/routes/sellerCoupons.js).
// The discount comes out of this seller's own payable at checkout, never the
// platform's or another seller's.
export const couponAPI = {
  getMine: async () => api.get('/seller/coupons'),
  create: async (data: {
    code: string;
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    minOrderAmount?: number;
    maxDiscountAmount?: number;
    startsAt?: string;
    expiresAt: string;
    usageLimit?: number;
    perUserLimit?: number;
  }) => api.post('/seller/coupons', data),
  update: async (id: string, data: Partial<{ isActive: boolean; usageLimit: number; expiresAt: string }>) =>
    api.put(`/seller/coupons/${id}`, data),
  remove: async (id: string) => api.delete(`/seller/coupons/${id}`),
};

// Category API
export const categoryAPI = {
  getAll: async () => {
    return api.get('/categories');
  },
};
