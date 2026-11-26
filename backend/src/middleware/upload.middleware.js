import multer from 'multer';
import { ALLOWED_IMAGE_MIME_TYPES, ENV } from '../config/constants.js';
import { AppError } from '../utils/response.js';

const storage = multer.memoryStorage();

function imageFileFilter(_req, file, callback) {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
    return callback(
      new AppError(
        `Unsupported image format (${file.mimetype}). Allowed types: JPEG, PNG, WebP`,
        400,
        'INVALID_FILE_TYPE'
      )
    );
  }
  return callback(null, true);
}

const imageUpload = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: ENV.MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

export function acceptSingleImage(primaryField = 'image', fallbackField = 'file') {
  const fieldsMiddleware = imageUpload.fields([
    { name: primaryField, maxCount: 1 },
    { name: fallbackField, maxCount: 1 },
  ]);

  return (req, res, next) => {
    fieldsMiddleware(req, res, (err) => {
      if (err) {
        return next(err);
      }

      if (!req.file && req.files) {
        req.file =
          req.files[primaryField]?.[0] || req.files[fallbackField]?.[0] || undefined;
      }

      return next();
    });
  };
}
