import * as modelService from '../services/model.service.js';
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

export const listModels = asyncHandler(async (req, res) => {
  const { items, pagination } = await modelService.listModels(
    sanitizePublicCatalogQuery(req)
  );
  if (pagination) {
    return sendPaginated(res, items, pagination, 'Phone models retrieved');
  }
  return sendSuccess(res, items, 'Phone models retrieved');
});

export const getModel = asyncHandler(async (req, res) => {
  const model = await modelService.getModelByIdentifier(
    req.params.identifier,
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, model, 'Phone model retrieved');
});

export const createModel = asyncHandler(async (req, res) => {
  const model = await modelService.createModel(req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'model',
    action: 'created',
    recordId: model.id,
    data: model,
  });
  return sendCreated(res, model, 'Phone model created');
});

export const updateModel = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'model ID');
  const model = await modelService.updateModel(id, req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'model',
    action: 'updated',
    recordId: model.id,
    data: model,
  });
  return sendSuccess(res, model, 'Phone model updated');
});

export const toggleModelActive = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'model ID');
  const model = await modelService.toggleModelActive(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'model',
    action: 'toggled',
    recordId: model.id,
    data: model,
  });
  return sendSuccess(
    res,
    model,
    `Phone model ${model.isActive ? 'activated' : 'deactivated'}`
  );
});

export const reorderModels = asyncHandler(async (req, res) => {
  const models = await modelService.reorderModels(req.body?.orderedIds);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'model',
    action: 'reordered',
  });
  return sendSuccess(res, models, 'Phone models reordered');
});

export const deleteModel = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'model ID');
  const result = await modelService.deleteModel(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'model',
    action: 'deleted',
    recordId: id,
  });
  return sendSuccess(res, result, 'Phone model deleted');
});
