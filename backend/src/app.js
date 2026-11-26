import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { ENV, PATHS } from './config/constants.js';
import { checkDatabaseHealth } from './config/database.js';
import {
  apiRateLimiter,
  writeRateLimiter,
} from './middleware/rateLimit.middleware.js';
import apiRoutes from './routes/index.js';
import { sendSuccess, sendError, AppError } from './utils/response.js';
import {
  ensureDirectories,
  getLocalNetworkUrls,
  isOriginAllowedForRequest,
} from './utils/helpers.js';

const FRONTEND_DIST_DIR = path.resolve(PATHS.ROOT_DIR, '../frontend/dist');
const FRONTEND_INDEX_FILE = path.join(FRONTEND_DIST_DIR, 'index.html');

const app = express();

// Ensure local upload subdirectories exist before serving or storing files
ensureDirectories([
  PATHS.UPLOAD_DIR,
  PATHS.DESIGNS_DIR,
  PATHS.PREVIEWS_DIR,
  PATHS.PRINT_FILES_DIR,
  PATHS.CUSTOMER_UPLOADS_DIR,
]);

if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Security headers tuned so LAN & tunnel PWAs can load /uploads and Socket.io safely
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    frameguard: { action: 'deny' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  })
);

// Dynamic CORS allowing same-host URLs (e.g. Cloudflare Tunnel), CLIENT_URLS, and dev LAN
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    if (isOriginAllowedForRequest(origin, req)) {
      return callback(null, {
        origin: origin || true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Station-Code', 'X-Station-Role'],
      });
    }
    return callback(new AppError(`CORS blocked for origin: ${origin}`, 403, 'CORS_BLOCKED'));
  })
);

// HTTP request logger
app.use(morgan(ENV.IS_PROD ? 'combined' : 'dev'));

// Strict JSON / URL-encoded body size limits (uploads stream via Multer instead)
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Global & write endpoint rate limiters
app.use('/api', apiRateLimiter);
app.use('/api/media/upload', writeRateLimiter);
app.use('/api/selections', (req, res, next) =>
  req.method === 'POST' ? writeRateLimiter(req, res, next) : next()
);

// Static file serving for uploaded images only (dotfiles & directory listings disabled)
app.use(
  '/uploads',
  express.static(PATHS.UPLOAD_DIR, {
    maxAge: ENV.IS_PROD ? '7d' : '0',
    etag: true,
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);

app.use('/uploads', (_req, res) => {
  return sendError(res, 'Uploaded file not found', 404, 'FILE_NOT_FOUND');
});

// Health and LAN discovery endpoint (redacts network/error details in production)
app.get('/api/health', async (_req, res) => {
  const dbHealth = await checkDatabaseHealth();
  const payload = ENV.IS_PROD
    ? {
        status: dbHealth.connected ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
      }
    : {
        status: dbHealth.connected ? 'ok' : 'degraded',
        environment: ENV.NODE_ENV,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: { connected: dbHealth.connected, latencyMs: dbHealth.latencyMs },
        networkUrls: getLocalNetworkUrls(ENV.PORT),
      };

  if (!dbHealth.connected) {
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
      data: payload,
      error: {
        code: 'DATABASE_UNAVAILABLE',
      },
    });
  }

  return sendSuccess(res, payload, 'Server and database are healthy');
});

// Mount API routes and strict API 404 handler
app.use('/api', apiRoutes);
app.use('/api', (req, res) => {
  return sendError(
    res,
    `Route not found: ${req.method} ${req.originalUrl}`,
    404,
    'ROUTE_NOT_FOUND'
  );
});

// Serve built frontend/dist SPA automatically when present (single-port tunnel & production support)
if (process.env.SERVE_FRONTEND !== 'false' && fs.existsSync(FRONTEND_INDEX_FILE)) {
  app.use(
    express.static(FRONTEND_DIST_DIR, {
      index: false,
      maxAge: ENV.IS_PROD ? '7d' : '0',
    })
  );

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/socket.io')) {
      return next();
    }
    return res.sendFile(FRONTEND_INDEX_FILE);
  });
} else {
  // Root API summary when frontend/dist is not built
  app.get('/', (_req, res) => {
    return sendSuccess(
      res,
      {
        service: `${ENV.SHOP_NAME} API`,
        environment: ENV.IS_PROD ? 'production' : ENV.NODE_ENV,
        healthCheck: '/api/health',
      },
      'Custom Phone Case Selection System backend is running'
    );
  });
}

// 404 Not Found handler for unmatched routes
app.use((req, res) => {
  return sendError(
    res,
    `Route not found: ${req.method} ${req.originalUrl}`,
    404,
    'ROUTE_NOT_FOUND'
  );
});

// Global error handler
app.use((err, _req, res, _next) => {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.code, err.details);
  }

  if (err instanceof multer.MulterError) {
    const isSizeError = err.code === 'LIMIT_FILE_SIZE';
    return sendError(
      res,
      isSizeError
        ? `Uploaded file exceeds maximum allowed size of ${ENV.MAX_FILE_SIZE_MB}MB`
        : err.message,
      isSizeError ? 413 : 400,
      `UPLOAD_${err.code}`
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return sendError(
        res,
        'A record with the same unique value already exists',
        409,
        'UNIQUE_CONSTRAINT_VIOLATION',
        ENV.IS_PROD ? undefined : { target: err.meta?.target || null }
      );
    }
    if (err.code === 'P2025') {
      return sendError(res, 'Requested record was not found', 404, 'RECORD_NOT_FOUND');
    }
    if (err.code === 'P2003') {
      return sendError(
        res,
        'Operation failed due to invalid related reference',
        400,
        'FOREIGN_KEY_VIOLATION',
        ENV.IS_PROD ? undefined : { field: err.meta?.field_name || null }
      );
    }
    return sendError(res, 'Database request error', 400, `PRISMA_${err.code}`);
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return sendError(res, 'Invalid data format sent to database', 400, 'DATABASE_VALIDATION_ERROR');
  }

  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    const isTooLarge = err.type === 'entity.too.large';
    return sendError(
      res,
      isTooLarge ? 'Request body exceeds 100kb limit' : 'Malformed JSON request body',
      isTooLarge ? 413 : 400,
      isTooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON'
    );
  }

  console.error('[Error]', ENV.IS_PROD ? err.message : err);

  return sendError(
    res,
    ENV.IS_PROD ? 'Internal server error' : err.message || 'Internal server error',
    err.statusCode || 500,
    err.code || 'INTERNAL_SERVER_ERROR',
    ENV.IS_PROD ? undefined : { stack: err.stack }
  );
});

export { app };
export default app;
