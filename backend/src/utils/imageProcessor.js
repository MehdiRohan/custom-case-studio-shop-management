import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PATHS } from '../config/constants.js';
import { ensureDirectories } from './helpers.js';
import { AppError } from './response.js';

sharp.concurrency(2);

const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_INPUT_PIXELS = 40_000_000;

function matchesRasterMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true;
  }
  return false;
}

function getPublicUrlFromPath(absFilePath) {
  const relative = path.relative(PATHS.UPLOAD_DIR, absFilePath).replace(/\\/g, '/');
  return `/uploads/${relative}`;
}

function sanitizeDisplayOriginalName(name = 'upload') {
  return (
    path
      .basename(String(name || 'upload'))
      .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
      .slice(0, 120) || 'upload'
  );
}

export async function processAndSaveImage(file, options = {}) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new AppError('Non-empty image file buffer is required', 400, 'IMAGE_REQUIRED');
  }

  if (!matchesRasterMagicBytes(file.buffer)) {
    throw new AppError(
      'Uploaded file signature is not a valid JPEG, PNG, or WebP image',
      400,
      'INVALID_IMAGE_MAGIC_BYTES'
    );
  }

  const {
    targetDir = PATHS.CUSTOMER_UPLOADS_DIR,
    maxWidth = 2000,
    maxHeight = 2000,
    thumbWidth = 480,
    thumbHeight = 480,
    quality = 90,
    preservePng = false,
    generateThumbnail = true,
  } = options;

  const resolvedTarget = path.resolve(targetDir);
  const uploadRoot = path.resolve(PATHS.UPLOAD_DIR);
  if (
    resolvedTarget !== uploadRoot &&
    !resolvedTarget.startsWith(uploadRoot + path.sep)
  ) {
    throw new AppError('Invalid upload target directory', 500, 'INVALID_UPLOAD_DIR');
  }

  ensureDirectories([resolvedTarget]);

  let metadata;
  try {
    metadata = await sharp(file.buffer, {
      failOn: 'error',
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
  } catch {
    throw new AppError(
      'Uploaded file is corrupt, oversized in pixel dimensions, or unreadable',
      400,
      'INVALID_IMAGE_FILE'
    );
  }

  if (!ALLOWED_SHARP_FORMATS.has(metadata.format)) {
    throw new AppError(
      'Unsupported image format. Only JPEG, PNG, and WebP are permitted.',
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  if (!metadata.width || !metadata.height) {
    throw new AppError(
      'Could not determine image dimensions',
      400,
      'INVALID_IMAGE_DIMENSIONS'
    );
  }

  const usePng = preservePng || Boolean(metadata.hasAlpha) || metadata.format === 'png';
  const ext = usePng ? '.png' : '.jpg';
  const outputMime = usePng ? 'image/png' : 'image/jpeg';
  const fileId = crypto.randomUUID();
  const storedName = `${fileId}${ext}`;
  const filePath = path.join(resolvedTarget, storedName);

  let pipeline = sharp(file.buffer, {
    failOn: 'error',
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .rotate()
    .resize({
      width: maxWidth,
      height: maxHeight,
      fit: 'inside',
      withoutEnlargement: true,
    });

  if (usePng) {
    pipeline = pipeline.png({ compressionLevel: 8, adaptiveFiltering: true });
  } else {
    pipeline = pipeline.jpeg({ quality, mozjpeg: true });
  }

  const mainInfo = await pipeline.toFile(filePath);

  let thumbnailPath = null;
  let thumbnailUrl = null;

  if (generateThumbnail) {
    const thumbName = `${fileId}-thumb.webp`;
    thumbnailPath = path.join(resolvedTarget, thumbName);
    await sharp(file.buffer, {
      failOn: 'error',
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize({
        width: thumbWidth,
        height: thumbHeight,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toFile(thumbnailPath);

    thumbnailUrl = getPublicUrlFromPath(thumbnailPath);
  }

  return {
    originalName: sanitizeDisplayOriginalName(file.originalname || storedName),
    storedName,
    mimeType: outputMime,
    sizeBytes: mainInfo.size,
    filePath,
    publicUrl: getPublicUrlFromPath(filePath),
    thumbnailPath,
    thumbnailUrl,
    widthPx: mainInfo.width,
    heightPx: mainInfo.height,
  };
}

export async function deleteLocalUploadByUrl(publicUrl) {
  if (!publicUrl || typeof publicUrl !== 'string' || !publicUrl.startsWith('/uploads/')) {
    return;
  }

  const relativePath = publicUrl.replace(/^\/uploads\//, '');
  const resolved = path.resolve(PATHS.UPLOAD_DIR, relativePath);
  const uploadRoot = path.resolve(PATHS.UPLOAD_DIR);

  if (!resolved.startsWith(uploadRoot + path.sep)) {
    return;
  }

  await fs.unlink(resolved).catch(() => {});

  const parsed = path.parse(resolved);
  if (!parsed.name.endsWith('-thumb')) {
    const thumbCandidate = path.join(parsed.dir, `${parsed.name}-thumb.webp`);
    await fs.unlink(thumbCandidate).catch(() => {});
  }
}
