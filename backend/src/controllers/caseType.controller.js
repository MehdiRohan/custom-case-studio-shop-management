import * as caseTypeService from '../services/caseType.service.js';
import {
  emitCatalogUpdated,
  emitStockUpdated,
  parsePositiveIntId,
  sanitizePublicCatalogQuery,
} from '../utils/helpers.js';
import {
  asyncHandler,
  sendCreated,
  sendPaginated,
  sendSuccess,
} from '../utils/response.js';

export const listCaseTypes = asyncHandler(async (req, res) => {
  const { items, pagination } = await caseTypeService.listCaseTypes(
    sanitizePublicCatalogQuery(req)
  );
  if (pagination) {
    return sendPaginated(res, items, pagination, 'Case types retrieved');
  }
  return sendSuccess(res, items, 'Case types retrieved');
});

export const getCaseType = asyncHandler(async (req, res) => {
  const caseType = await caseTypeService.getCaseTypeByIdentifier(
    req.params.identifier,
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, caseType, 'Case type retrieved');
});

export const createCaseType = asyncHandler(async (req, res) => {
  const caseType = await caseTypeService.createCaseType(req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'caseType',
    action: 'created',
    recordId: caseType.id,
    data: caseType,
  });
  return sendCreated(res, caseType, 'Case type created');
});

export const updateCaseType = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'case type ID');
  const caseType = await caseTypeService.updateCaseType(id, req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'caseType',
    action: 'updated',
    recordId: caseType.id,
    data: caseType,
  });
  return sendSuccess(res, caseType, 'Case type updated');
});

export const toggleCaseTypeActive = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'case type ID');
  const caseType = await caseTypeService.toggleCaseTypeActive(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'caseType',
    action: 'toggled',
    recordId: caseType.id,
    data: caseType,
  });
  return sendSuccess(
    res,
    caseType,
    `Case type ${caseType.isActive ? 'activated' : 'deactivated'}`
  );
});

export const reorderCaseTypes = asyncHandler(async (req, res) => {
  const caseTypes = await caseTypeService.reorderCaseTypes(req.body?.orderedIds);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'caseType',
    action: 'reordered',
  });
  return sendSuccess(res, caseTypes, 'Case types reordered');
});

export const upsertCaseStock = asyncHandler(async (req, res) => {
  const caseTypeId = parsePositiveIntId(req.params.id, 'case type ID');
  const stock = await caseTypeService.upsertCaseStock(caseTypeId, req.body);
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
    action: 'updated',
    recordId: stock.id,
  });

  return sendSuccess(res, stock, 'Case blank stock updated');
});

export const deleteCaseType = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'case type ID');
  const result = await caseTypeService.deleteCaseType(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'caseType',
    action: 'deleted',
    recordId: id,
  });
  return sendSuccess(res, result, 'Case type deleted');
});
