export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'APP_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export function sendSuccess(
  res,
  data = null,
  message = 'Success',
  statusCode = 200,
  meta = undefined
) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

export function sendCreated(res, data = null, message = 'Created successfully') {
  return sendSuccess(res, data, message, 201);
}

export function sendPaginated(
  res,
  items = [],
  pagination = {},
  message = 'Fetched successfully'
) {
  return sendSuccess(res, items, message, 200, { pagination });
}

export function sendError(
  res,
  message = 'Something went wrong',
  statusCode = 500,
  code = 'ERROR',
  details = undefined
) {
  const errorBody = { code };
  if (details !== undefined) {
    errorBody.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    message,
    data: null,
    error: errorBody,
  });
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
