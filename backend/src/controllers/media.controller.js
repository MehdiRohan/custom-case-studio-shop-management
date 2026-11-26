import * as mediaService from '../services/media.service.js';
import {
  asyncHandler,
  sendCreated,
  sendPaginated,
  sendSuccess,
} from '../utils/response.js';

export const uploadCustomerMedia = asyncHandler(async (req, res) => {
  const uploadedFrom =
    req.body?.uploadedFrom || req.headers['x-station-role'] || undefined;
  const asset = await mediaService.uploadCustomerMedia(req.file, { uploadedFrom });
  return sendCreated(res, asset, 'Image uploaded and optimized');
});

export const uploadRenderedAsset = asyncHandler(async (req, res) => {
  const uploadedFrom =
    req.body?.uploadedFrom || req.headers['x-station-role'] || undefined;
  const asset = await mediaService.uploadRenderedAsset(req.file, {
    ...req.body,
    uploadedFrom,
  });
  return sendCreated(res, asset, 'Rendered asset saved');
});

export const listMedia = asyncHandler(async (req, res) => {
  const { items, pagination } = await mediaService.listMedia(req.query);
  return sendPaginated(res, items, pagination, 'Media assets retrieved');
});

export const getMedia = asyncHandler(async (req, res) => {
  const asset = await mediaService.getMediaById(req.params.id);
  return sendSuccess(res, asset, 'Media asset retrieved');
});

export const deleteMedia = asyncHandler(async (req, res) => {
  const result = await mediaService.deleteMedia(req.params.id, req.query);
  return sendSuccess(res, result, 'Media asset deleted');
});
