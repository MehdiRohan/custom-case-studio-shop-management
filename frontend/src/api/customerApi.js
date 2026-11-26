import { apiRequest } from './client.js';

function kioskHeaders(stationCode = 'TAB-KIOSK-01') {
  return {
    'X-Station-Code': stationCode,
    'X-Station-Role': 'KIOSK_TABLET',
  };
}

export const customerApi = {
  getHealth: () =>
    apiRequest('/api/health', { skipAuth: true }),

  listBrands: () =>
    apiRequest('/api/brands', {
      params: { all: true },
      skipAuth: true,
    }),

  listModels: (params = {}) =>
    apiRequest('/api/models', {
      params: { all: true, ...params },
      skipAuth: true,
    }),

  getModel: (identifier) =>
    apiRequest(`/api/models/${identifier}`, { skipAuth: true }),

  getModelAvailability: (phoneModelId) =>
    apiRequest(`/api/availability/models/${phoneModelId}`, { skipAuth: true }),

  checkAvailability: (params) =>
    apiRequest('/api/availability/check', { params, skipAuth: true }),

  listDesignCategories: () =>
    apiRequest('/api/designs/categories', { skipAuth: true }),

  listDesigns: (params = {}) =>
    apiRequest('/api/designs', {
      params: { all: true, ...params },
      skipAuth: true,
    }),

  getDesign: (identifier) =>
    apiRequest(`/api/designs/${identifier}`, { skipAuth: true }),

  uploadCustomerPhoto: (file, stationCode = 'TAB-KIOSK-01') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('uploadedFrom', 'KIOSK_TABLET');
    return apiRequest('/api/media/upload', {
      method: 'POST',
      body: fd,
      headers: kioskHeaders(stationCode),
      skipAuth: true,
    });
  },

  createSelection: (payload, stationCode = 'TAB-KIOSK-01') =>
    apiRequest('/api/selections', {
      method: 'POST',
      body: { ...payload, stationId: stationCode },
      headers: kioskHeaders(stationCode),
      skipAuth: true,
    }),

  getSelection: (idOrCode) =>
    apiRequest(`/api/selections/${encodeURIComponent(idOrCode)}`, {
      skipAuth: true,
    }),

  syncDraft: (payload, stationCode = 'TAB-KIOSK-01') =>
    apiRequest('/api/selections/sync-draft', {
      method: 'POST',
      body: { ...payload, stationId: stationCode },
      headers: kioskHeaders(stationCode),
      skipAuth: true,
    }),
};
