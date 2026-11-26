import * as availabilityService from '../services/availability.service.js';
import {
  emitCatalogUpdated,
  emitStockUpdated,
  parsePositiveIntId,
  sanitizePublicCatalogQuery,
} from '../utils/helpers.js';
import {
  asyncHandler,
  sendPaginated,
  sendSuccess,
} from '../utils/response.js';

export const listAvailability = asyncHandler(async (req, res) => {
  const { items, pagination } = await availabilityService.listAvailability(
    sanitizePublicCatalogQuery(req)
  );
  if (pagination) {
    return sendPaginated(res, items, pagination, 'Stock availability retrieved');
  }
  return sendSuccess(res, items, 'Stock availability retrieved');
});

export const checkAvailability = asyncHandler(async (req, res) => {
  const result = await availabilityService.checkAvailability(req.query);
  return sendSuccess(res, result, 'Availability check completed');
});

export const getAvailabilityByModel = asyncHandler(async (req, res) => {
  const phoneModelId = parsePositiveIntId(req.params.phoneModelId, 'phone model ID');
  const result = await availabilityService.getAvailabilityByModel(
    phoneModelId,
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, result, 'Model case availability retrieved');
});

export const getLowStockAlerts = asyncHandler(async (_req, res) => {
  const items = await availabilityService.getLowStockAlerts();
  return sendSuccess(res, items, 'Low stock alerts retrieved');
});

export const upsertAvailability = asyncHandler(async (req, res) => {
  const stock = await availabilityService.upsertAvailability(req.body);
  const io = req.app.get('io');

  emitStockUpdated(io, {
    phoneModelId: stock.phoneModelId,
    caseTypeId: stock.caseTypeId,
    blankColor: stock.blankColor,
    stockQty: stock.stockQty,
    isAvailable: stock.isAvailable,
  });
  emitCatalogUpdated(io, {
    entity: 'stock',
    action: 'upserted',
    recordId: stock.id,
  });

  return sendSuccess(res, stock, 'Case availability saved');
});

export const adjustStock = asyncHandler(async (req, res) => {
  const stockId = parsePositiveIntId(req.params.id, 'stock ID');
  const stock = await availabilityService.adjustStock(stockId, req.body);
  const io = req.app.get('io');

  emitStockUpdated(io, {
    phoneModelId: stock.phoneModelId,
    caseTypeId: stock.caseTypeId,
    blankColor: stock.blankColor,
    stockQty: stock.stockQty,
    isAvailable: stock.isAvailable,
  });
  emitCatalogUpdated(io, {
    entity: 'stock',
    action: 'adjusted',
    recordId: stock.id,
  });

  return sendSuccess(res, stock, 'Case stock adjusted');
});

export const bulkUpdateAvailability = asyncHandler(async (req, res) => {
  const updated = await availabilityService.bulkUpdateAvailability(req.body?.updates);
  const io = req.app.get('io');

  for (const stock of updated) {
    emitStockUpdated(io, {
      phoneModelId: stock.phoneModelId,
      caseTypeId: stock.caseTypeId,
      blankColor: stock.blankColor,
      stockQty: stock.stockQty,
      isAvailable: stock.isAvailable,
    });
  }
  emitCatalogUpdated(io, {
    entity: 'stock',
    action: 'bulk_updated',
  });

  return sendSuccess(res, updated, 'Bulk availability updated');
});
