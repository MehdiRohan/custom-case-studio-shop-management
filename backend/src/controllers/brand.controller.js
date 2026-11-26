import * as brandService from '../services/brand.service.js';
import {
  emitCatalogUpdated,
  parsePositiveIntId,
  sanitizePublicCatalogQuery,
} from '../utils/helpers.js';
import {
  asyncHandler,
  sendCreated,
  sendPaginated,
  sendSuccess,
} from '../utils/response.js';

export const listBrands = asyncHandler(async (req, res) => {
  const { items, pagination } = await brandService.listBrands(
    sanitizePublicCatalogQuery(req)
  );
  if (pagination) {
    return sendPaginated(res, items, pagination, 'Phone brands retrieved');
  }
  return sendSuccess(res, items, 'Phone brands retrieved');
});

export const getBrand = asyncHandler(async (req, res) => {
  const brand = await brandService.getBrandByIdentifier(
    req.params.identifier,
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, brand, 'Phone brand retrieved');
});

export const createBrand = asyncHandler(async (req, res) => {
  const brand = await brandService.createBrand(req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'brand',
    action: 'created',
    recordId: brand.id,
    data: brand,
  });
  return sendCreated(res, brand, 'Phone brand created');
});

export const updateBrand = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'brand ID');
  const brand = await brandService.updateBrand(id, req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'brand',
    action: 'updated',
    recordId: brand.id,
    data: brand,
  });
  return sendSuccess(res, brand, 'Phone brand updated');
});

export const toggleBrandActive = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'brand ID');
  const brand = await brandService.toggleBrandActive(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'brand',
    action: 'toggled',
    recordId: brand.id,
    data: brand,
  });
  return sendSuccess(
    res,
    brand,
    `Phone brand ${brand.isActive ? 'activated' : 'deactivated'}`
  );
});

export const reorderBrands = asyncHandler(async (req, res) => {
  const brands = await brandService.reorderBrands(req.body?.orderedIds);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'brand',
    action: 'reordered',
  });
  return sendSuccess(res, brands, 'Phone brands reordered');
});

export const deleteBrand = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'brand ID');
  const result = await brandService.deleteBrand(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'brand',
    action: 'deleted',
    recordId: id,
  });
  return sendSuccess(res, result, 'Phone brand deleted');
});
