import { apiRequest } from './client.js';

export const authApi = {
  login: (credentials) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: credentials,
      skipAuth: true,
    }),
  verifyPin: (payload) =>
    apiRequest('/api/auth/verify-pin', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),
  me: () => apiRequest('/api/auth/me'),
  changePin: (payload) =>
    apiRequest('/api/auth/change-pin', { method: 'PATCH', body: payload }),
  listStaff: () => apiRequest('/api/auth/staff'),
};

export const brandsApi = {
  list: (params = {}) => apiRequest('/api/brands', { params }),
  get: (identifier, params = {}) =>
    apiRequest(`/api/brands/${identifier}`, { params }),
  create: (data) => apiRequest('/api/brands', { method: 'POST', body: data }),
  update: (id, data) =>
    apiRequest(`/api/brands/${id}`, { method: 'PUT', body: data }),
  toggle: (id) =>
    apiRequest(`/api/brands/${id}/toggle`, { method: 'PATCH' }),
  reorder: (orderedIds) =>
    apiRequest('/api/brands/reorder', {
      method: 'PATCH',
      body: { orderedIds },
    }),
  remove: (id) => apiRequest(`/api/brands/${id}`, { method: 'DELETE' }),
};

export const modelsApi = {
  list: (params = {}) => apiRequest('/api/models', { params }),
  get: (identifier, params = {}) =>
    apiRequest(`/api/models/${identifier}`, { params }),
  create: (data) => apiRequest('/api/models', { method: 'POST', body: data }),
  update: (id, data) =>
    apiRequest(`/api/models/${id}`, { method: 'PUT', body: data }),
  toggle: (id) =>
    apiRequest(`/api/models/${id}/toggle`, { method: 'PATCH' }),
  reorder: (orderedIds) =>
    apiRequest('/api/models/reorder', {
      method: 'PATCH',
      body: { orderedIds },
    }),
  remove: (id) => apiRequest(`/api/models/${id}`, { method: 'DELETE' }),
};

export const caseTypesApi = {
  list: (params = {}) => apiRequest('/api/case-types', { params }),
  get: (identifier, params = {}) =>
    apiRequest(`/api/case-types/${identifier}`, { params }),
  create: (data) =>
    apiRequest('/api/case-types', { method: 'POST', body: data }),
  update: (id, data) =>
    apiRequest(`/api/case-types/${id}`, { method: 'PUT', body: data }),
  toggle: (id) =>
    apiRequest(`/api/case-types/${id}/toggle`, { method: 'PATCH' }),
  reorder: (orderedIds) =>
    apiRequest('/api/case-types/reorder', {
      method: 'PATCH',
      body: { orderedIds },
    }),
  upsertStock: (id, data) =>
    apiRequest(`/api/case-types/${id}/stock`, { method: 'PUT', body: data }),
  remove: (id) => apiRequest(`/api/case-types/${id}`, { method: 'DELETE' }),
};

export const availabilityApi = {
  list: (params = {}) => apiRequest('/api/availability', { params }),
  check: (params = {}) => apiRequest('/api/availability/check', { params }),
  lowStock: () => apiRequest('/api/availability/low-stock'),
  byModel: (phoneModelId, params = {}) =>
    apiRequest(`/api/availability/models/${phoneModelId}`, { params }),
  upsert: (data) =>
    apiRequest('/api/availability', { method: 'PUT', body: data }),
  adjust: (id, data) =>
    apiRequest(`/api/availability/${id}/adjust`, { method: 'PATCH', body: data }),
  bulkUpdate: (updates) =>
    apiRequest('/api/availability/bulk', {
      method: 'POST',
      body: { updates },
    }),
};

export const designsApi = {
  listCategories: (params = {}) =>
    apiRequest('/api/designs/categories', { params }),
  createCategory: (data) =>
    apiRequest('/api/designs/categories', { method: 'POST', body: data }),
  updateCategory: (id, data) =>
    apiRequest(`/api/designs/categories/${id}`, { method: 'PUT', body: data }),
  toggleCategory: (id) =>
    apiRequest(`/api/designs/categories/${id}/toggle`, { method: 'PATCH' }),
  deleteCategory: (id) =>
    apiRequest(`/api/designs/categories/${id}`, { method: 'DELETE' }),

  list: (params = {}) => apiRequest('/api/designs', { params }),
  get: (identifier, params = {}) =>
    apiRequest(`/api/designs/${identifier}`, { params }),
  create: (formDataOrJson) =>
    apiRequest('/api/designs', { method: 'POST', body: formDataOrJson }),
  update: (id, formDataOrJson) =>
    apiRequest(`/api/designs/${id}`, { method: 'PUT', body: formDataOrJson }),
  toggle: (id) =>
    apiRequest(`/api/designs/${id}/toggle`, { method: 'PATCH' }),
  reorder: (orderedIds) =>
    apiRequest('/api/designs/reorder', {
      method: 'PATCH',
      body: { orderedIds },
    }),
  remove: (id) => apiRequest(`/api/designs/${id}`, { method: 'DELETE' }),
};

export const mediaApi = {
  list: (params = {}) => apiRequest('/api/media', { params }),
  uploadCustomer: (file, uploadedFrom = 'KIOSK_TABLET') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('uploadedFrom', uploadedFrom);
    return apiRequest('/api/media/upload', { method: 'POST', body: fd });
  },
  uploadPreview: (file, type = 'preview', saveRecord = false) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('type', type);
    fd.append('saveRecord', String(saveRecord));
    return apiRequest('/api/media/upload-preview', { method: 'POST', body: fd });
  },
  remove: (id, force = false) =>
    apiRequest(`/api/media/${id}`, {
      method: 'DELETE',
      params: force ? { force: 'true' } : undefined,
    }),
};

export const selectionsApi = {
  list: (params = {}) => apiRequest('/api/selections', { params }),
  queue: () => apiRequest('/api/selections/queue'),
  stats: () => apiRequest('/api/selections/stats'),
  get: (idOrCode) => apiRequest(`/api/selections/${idOrCode}`),
  updateStatus: (id, payload) =>
    apiRequest(`/api/selections/${id}/status`, { method: 'PATCH', body: payload }),
};
