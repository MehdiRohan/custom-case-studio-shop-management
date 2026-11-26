import * as designService from '../services/design.service.js';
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

// Categories

export const listCategories = asyncHandler(async (req, res) => {
  const categories = await designService.listCategories(
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, categories, 'Design categories retrieved');
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await designService.createCategory(req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'designCategory',
    action: 'created',
    recordId: category.id,
    data: category,
  });
  return sendCreated(res, category, 'Design category created');
});

export const updateCategory = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'category ID');
  const category = await designService.updateCategory(id, req.body);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'designCategory',
    action: 'updated',
    recordId: category.id,
    data: category,
  });
  return sendSuccess(res, category, 'Design category updated');
});

export const toggleCategoryActive = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'category ID');
  const category = await designService.toggleCategoryActive(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'designCategory',
    action: 'toggled',
    recordId: category.id,
    data: category,
  });
  return sendSuccess(
    res,
    category,
    `Design category ${category.isActive ? 'activated' : 'deactivated'}`
  );
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'category ID');
  const result = await designService.deleteCategory(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'designCategory',
    action: 'deleted',
    recordId: id,
  });
  return sendSuccess(res, result, 'Design category deleted');
});

// Designs

export const listDesigns = asyncHandler(async (req, res) => {
  const { items, pagination } = await designService.listDesigns(
    sanitizePublicCatalogQuery(req)
  );
  if (pagination) {
    return sendPaginated(res, items, pagination, 'Designs retrieved');
  }
  return sendSuccess(res, items, 'Designs retrieved');
});

export const getDesign = asyncHandler(async (req, res) => {
  const design = await designService.getDesignByIdentifier(
    req.params.identifier,
    sanitizePublicCatalogQuery(req)
  );
  return sendSuccess(res, design, 'Design retrieved');
});

export const createDesign = asyncHandler(async (req, res) => {
  const design = await designService.createDesign(req.body, req.file);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'design',
    action: 'created',
    recordId: design.id,
    data: design,
  });
  return sendCreated(res, design, 'Design template created');
});

export const updateDesign = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'design ID');
  const design = await designService.updateDesign(id, req.body, req.file);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'design',
    action: 'updated',
    recordId: design.id,
    data: design,
  });
  return sendSuccess(res, design, 'Design template updated');
});

export const toggleDesignActive = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'design ID');
  const design = await designService.toggleDesignActive(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'design',
    action: 'toggled',
    recordId: design.id,
    data: design,
  });
  return sendSuccess(
    res,
    design,
    `Design template ${design.isActive ? 'activated' : 'deactivated'}`
  );
});

export const reorderDesigns = asyncHandler(async (req, res) => {
  const designs = await designService.reorderDesigns(req.body?.orderedIds);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'design',
    action: 'reordered',
  });
  return sendSuccess(res, designs, 'Design templates reordered');
});

export const deleteDesign = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'design ID');
  const result = await designService.deleteDesign(id);
  emitCatalogUpdated(req.app.get('io'), {
    entity: 'design',
    action: 'deleted',
    recordId: id,
  });
  return sendSuccess(res, result, 'Design template deleted');
});
