import { PATHS, STATION_ROLE } from '../config/constants.js';
import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  parseBooleanQuery,
  parsePagination,
} from '../utils/helpers.js';
import {
  deleteLocalUploadByUrl,
  processAndSaveImage,
} from '../utils/imageProcessor.js';
import { AppError } from '../utils/response.js';

export async function uploadCustomerMedia(file, payload = {}) {
  if (!file) {
    throw new AppError('Image file is required', 400, 'IMAGE_FILE_REQUIRED');
  }

  const rawRole = payload.uploadedFrom
    ? String(payload.uploadedFrom).trim().toUpperCase()
    : STATION_ROLE.KIOSK_TABLET;

  const uploadedFrom = Object.values(STATION_ROLE).includes(rawRole)
    ? rawRole
    : STATION_ROLE.KIOSK_TABLET;

  const processed = await processAndSaveImage(file, {
    targetDir: PATHS.CUSTOMER_UPLOADS_DIR,
    prefix: 'customer',
    maxWidth: 2400,
    maxHeight: 2400,
    thumbWidth: 480,
    thumbHeight: 480,
    quality: 92,
    preservePng: false,
    generateThumbnail: true,
  });

  try {
    const asset = await prisma.uploadedAsset.create({
      data: {
        originalName: processed.originalName,
        storedName: processed.storedName,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        filePath: processed.filePath,
        publicUrl: processed.publicUrl,
        widthPx: processed.widthPx,
        heightPx: processed.heightPx,
        uploadedFrom,
      },
    });

    const { filePath: _internalPath, ...publicAsset } = asset;
    return {
      ...publicAsset,
      thumbnailUrl: processed.thumbnailUrl,
    };
  } catch (error) {
    await deleteLocalUploadByUrl(processed.publicUrl);
    throw error;
  }
}

export async function uploadRenderedAsset(file, payload = {}) {
  if (!file) {
    throw new AppError('Image file is required', 400, 'IMAGE_FILE_REQUIRED');
  }

  const assetType =
    typeof payload.type === 'string' && payload.type.trim().toLowerCase() === 'print'
      ? 'print'
      : 'preview';

  const isPrint = assetType === 'print';
  const targetDir = isPrint ? PATHS.PRINT_FILES_DIR : PATHS.PREVIEWS_DIR;

  const processed = await processAndSaveImage(file, {
    targetDir,
    prefix: assetType,
    maxWidth: isPrint ? 3600 : 1200,
    maxHeight: isPrint ? 3600 : 1200,
    quality: isPrint ? 95 : 88,
    preservePng: true,
    generateThumbnail: false,
  });

  const saveRecord = parseBooleanQuery(payload.saveRecord, false);
  if (!saveRecord) {
    return {
      type: assetType,
      storedName: processed.storedName,
      mimeType: processed.mimeType,
      sizeBytes: processed.sizeBytes,
      publicUrl: processed.publicUrl,
      widthPx: processed.widthPx,
      heightPx: processed.heightPx,
    };
  }

  const rawRole = payload.uploadedFrom
    ? String(payload.uploadedFrom).trim().toUpperCase()
    : STATION_ROLE.KIOSK_TABLET;
  const uploadedFrom = Object.values(STATION_ROLE).includes(rawRole)
    ? rawRole
    : STATION_ROLE.KIOSK_TABLET;

  try {
    const asset = await prisma.uploadedAsset.create({
      data: {
        originalName: processed.originalName,
        storedName: processed.storedName,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        filePath: processed.filePath,
        publicUrl: processed.publicUrl,
        widthPx: processed.widthPx,
        heightPx: processed.heightPx,
        uploadedFrom,
      },
    });

    const { filePath: _internalPath, ...publicAsset } = asset;
    return {
      type: assetType,
      ...publicAsset,
    };
  } catch (error) {
    await deleteLocalUploadByUrl(processed.publicUrl);
    throw error;
  }
}

export async function listMedia(query = {}) {
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const uploadedFrom =
    typeof query.uploadedFrom === 'string' && query.uploadedFrom.trim()
      ? query.uploadedFrom.trim().toUpperCase()
      : null;

  if (uploadedFrom && !Object.values(STATION_ROLE).includes(uploadedFrom)) {
    throw new AppError(
      `Invalid uploadedFrom filter. Allowed: ${Object.values(STATION_ROLE).join(', ')}`,
      400,
      'INVALID_STATION_ROLE'
    );
  }

  const where = {
    ...(uploadedFrom ? { uploadedFrom } : {}),
    ...(search
      ? {
          OR: [
            { originalName: { contains: search, mode: 'insensitive' } },
            { storedName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const { page, limit, skip, take } = parsePagination(query);
  const [total, items] = await prisma.$transaction([
    prisma.uploadedAsset.count({ where }),
    prisma.uploadedAsset.findMany({
      where,
      include: {
        _count: { select: { orderItems: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getMediaById(id) {
  const asset = await prisma.uploadedAsset.findUnique({
    where: { id },
    include: {
      _count: { select: { orderItems: true } },
    },
  });

  if (!asset) {
    throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
  }

  return asset;
}

export async function deleteMedia(id, query = {}) {
  const force = parseBooleanQuery(query.force, false);

  const asset = await prisma.uploadedAsset.findUnique({
    where: { id },
    include: {
      _count: { select: { orderItems: true } },
    },
  });

  if (!asset) {
    throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
  }

  if (!force && asset._count.orderItems > 0) {
    throw new AppError(
      'Cannot delete media asset because it is linked to an existing selection order. Pass ?force=true to override.',
      409,
      'MEDIA_IN_USE'
    );
  }

  await prisma.uploadedAsset.delete({ where: { id } });
  await deleteLocalUploadByUrl(asset.publicUrl);

  return {
    deletedId: id,
    storedName: asset.storedName,
  };
}
