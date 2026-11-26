import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ENV,
  PAGINATION,
  SHOP_DEFAULTS,
  SOCKET_EVENTS,
  SOCKET_ROOMS,
  VALID_STATUS_TRANSITIONS,
} from '../config/constants.js';
import { AppError } from './response.js';

export function slugify(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateOrderCode(
  sequenceNumber = 1,
  prefix = SHOP_DEFAULTS.ORDER_CODE_PREFIX,
  date = new Date()
) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const seq = String(Math.max(1, Number(sequenceNumber) || 1)).padStart(4, '0');
  return `${String(prefix).toUpperCase()}-${year}${month}${day}-${seq}`;
}

export function generateSku(brandSlug, modelSlug, caseSlug, color = 'Black') {
  return [brandSlug, modelSlug, caseSlug, color]
    .map((part) => slugify(part))
    .filter(Boolean)
    .join('-')
    .toUpperCase();
}

export function toDecimalNumber(value, decimals = 2) {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  const factor = 10 ** decimals;
  return Math.round((numeric + Number.EPSILON) * factor) / factor;
}

export function formatCurrency(
  amount,
  symbol = SHOP_DEFAULTS.CURRENCY_SYMBOL,
  decimals = 2
) {
  const value = toDecimalNumber(amount, decimals).toFixed(decimals);
  return `${symbol}${value}`;
}

export function calculateLineTotal(unitPrice, quantity = 1, extraPrice = 0) {
  const safeQty = Math.max(1, Number.parseInt(quantity, 10) || 1);
  const unit = toDecimalNumber(Number(unitPrice || 0) + Number(extraPrice || 0));
  return {
    unitPrice: unit,
    quantity: safeQty,
    lineTotal: toDecimalNumber(unit * safeQty),
  };
}

export function calculateOrderTotals(items = [], discountAmount = 0) {
  const subtotal = toDecimalNumber(
    items.reduce((sum, item) => sum + toDecimalNumber(item.lineTotal ?? 0), 0)
  );
  const safeDiscount = Math.min(
    subtotal,
    Math.max(0, toDecimalNumber(discountAmount))
  );
  const totalAmount = toDecimalNumber(subtotal - safeDiscount);

  return {
    subtotal,
    discountAmount: safeDiscount,
    totalAmount,
  };
}

export function parsePagination(query = {}) {
  const page = Math.max(
    PAGINATION.DEFAULT_PAGE,
    Number.parseInt(query.page, 10) || PAGINATION.DEFAULT_PAGE
  );
  const rawLimit =
    Number.parseInt(query.limit, 10) || PAGINATION.DEFAULT_LIMIT;
  const limit = Math.min(PAGINATION.MAX_LIMIT, Math.max(1, rawLimit));
  const skip = (page - 1) * limit;

  return { page, limit, skip, take: limit };
}

export function buildPaginationMeta(totalItems, page, limit) {
  const total = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

export function isValidStatusTransition(fromStatus, toStatus) {
  if (fromStatus === toStatus) return false;
  const allowed = VALID_STATUS_TRANSITIONS[fromStatus];
  if (!Array.isArray(allowed)) return false;
  return allowed.includes(toStatus);
}

export function getLocalNetworkUrls(port = 5000) {
  const interfaces = os.networkInterfaces();
  const urls = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!Array.isArray(entries)) continue;

    for (const entry of entries) {
      const isIPv4 = entry.family === 'IPv4' || entry.family === 4;
      if (isIPv4 && !entry.internal) {
        urls.push({
          name,
          address: entry.address,
          url: `http://${entry.address}:${port}`,
        });
      }
    }
  }

  return urls;
}

export function isLocalNetworkOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();

    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local')
    ) {
      return true;
    }

    const parts = host.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return false;
    }

    // RFC1918 private LAN ranges: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
    if (parts[0] === 10) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;

    return false;
  } catch {
    return false;
  }
}

export function isSameHostOrigin(origin, req) {
  if (!origin || typeof origin !== 'string' || !req) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost =
      process.env.TRUST_PROXY === 'true' ? req.headers['x-forwarded-host'] : null;
    const rawHost = String(forwardedHost || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(originHost && rawHost && originHost === rawHost);
  } catch {
    return false;
  }
}

export function isOriginAllowedForRequest(origin, req) {
  if (!origin) return true;
  if (ENV.CLIENT_URLS.includes(origin)) return true;
  if (isSameHostOrigin(origin, req)) return true;
  if (ENV.IS_DEV && ENV.ALLOW_LOCAL_NETWORK_CORS && isLocalNetworkOrigin(origin)) {
    return true;
  }
  return false;
}

export function ensureDirectories(dirs = []) {
  for (const dirPath of dirs) {
    if (dirPath && !fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }
}

export function sanitizeFileName(fileName = 'upload') {
  const ext = path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, '');
  const base = path.basename(fileName, path.extname(fileName));
  const cleanBase = slugify(base).slice(0, 60) || 'file';
  return `${cleanBase}${ext}`;
}

export function parseBooleanQuery(value, defaultValue = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return defaultValue;
}

export function parsePositiveIntId(rawId, label = 'ID') {
  const parsed = Number.parseInt(String(rawId ?? ''), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || String(parsed) !== String(rawId).trim()) {
    throw new AppError(`Invalid ${label}: must be a positive integer`, 400, 'INVALID_ID');
  }
  return parsed;
}

export function sanitizePublicCatalogQuery(req) {
  const isStaff = Boolean(req?.user?.isActive);
  return {
    ...req.query,
    includeInactive: isStaff
      ? parseBooleanQuery(req.query?.includeInactive, false)
      : false,
    all: isStaff ? parseBooleanQuery(req.query?.all, false) : req.query?.all,
    _isStaff: isStaff,
  };
}

export function sanitizeSearchQuery(rawSearch, maxLen = 100) {
  if (typeof rawSearch !== 'string') return '';
  return rawSearch.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
}

export function signJwt(
  payload = {},
  secret = ENV.JWT_SECRET,
  expiresInSeconds = ENV.JWT_EXPIRES_IN_SECONDS
) {
  if (!secret || typeof secret !== 'string') {
    throw new AppError('JWT signing secret is not configured', 500, 'JWT_CONFIG_ERROR');
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url'
  );
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: nowSeconds,
      exp: nowSeconds + expiresInSeconds,
    })
  ).toString('base64url');

  const signingInput = `${header}.${body}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

export function verifyJwt(token, secret = ENV.JWT_SECRET) {
  if (!secret || typeof secret !== 'string') {
    throw new AppError('JWT verification secret is not configured', 500, 'JWT_CONFIG_ERROR');
  }
  if (!token || typeof token !== 'string') {
    throw new AppError('Authentication token is required', 401, 'TOKEN_MISSING');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AppError('Malformed authentication token', 401, 'TOKEN_MALFORMED');
  }

  const [headerB64, payloadB64, signatureB64] = parts;

  let header;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  } catch {
    throw new AppError('Invalid token header', 401, 'TOKEN_INVALID');
  }

  if (!header || header.alg !== 'HS256' || (header.typ && header.typ !== 'JWT')) {
    throw new AppError('Unsupported token algorithm', 401, 'TOKEN_UNSUPPORTED_ALG');
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest();

  let providedSig;
  try {
    providedSig = Buffer.from(signatureB64, 'base64url');
  } catch {
    throw new AppError('Invalid token signature encoding', 401, 'TOKEN_INVALID');
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new AppError('Invalid authentication token', 401, 'TOKEN_INVALID');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new AppError('Invalid token payload', 401, 'TOKEN_INVALID');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new AppError('Authentication token missing expiration', 401, 'TOKEN_INVALID');
  }

  if (payload.exp <= nowSeconds) {
    throw new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
  }

  return payload;
}

function redactOrderForCustomerRoom(order) {
  if (!order) return null;
  return {
    id: order.id,
    orderCode: order.orderCode,
    status: order.status,
    priority: order.priority,
    totalAmount: order.totalAmount,
    readyAt: order.readyAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
  };
}

export function emitCatalogUpdated(io, { entity, action, recordId = null, data = null }) {
  if (!io) return;
  io.to(SOCKET_ROOMS.ALL_STATIONS).emit(SOCKET_EVENTS.CATALOG_UPDATED, {
    entity,
    action,
    recordId,
    data,
    timestamp: new Date().toISOString(),
  });
}

export function emitStockUpdated(io, payload) {
  if (!io) return;
  io.to(SOCKET_ROOMS.ALL_STATIONS).emit(SOCKET_EVENTS.STOCK_UPDATED, {
    ...payload,
    timestamp: new Date().toISOString(),
  });
}

export function emitOrderCreated(io, order) {
  if (!io || !order) return;
  io.to(SOCKET_ROOMS.ADMIN_COUNTER)
    .to(SOCKET_ROOMS.PRINT_QUEUE)
    .emit(SOCKET_EVENTS.ORDER_CREATED, {
      order,
      timestamp: new Date().toISOString(),
    });
}

export function emitOrderUpdated(io, order) {
  if (!io || !order) return;
  const now = new Date().toISOString();
  io.to(SOCKET_ROOMS.ADMIN_COUNTER)
    .to(SOCKET_ROOMS.PRINT_QUEUE)
    .emit(SOCKET_EVENTS.ORDER_UPDATED, {
      order,
      timestamp: now,
    });
  io.to(SOCKET_ROOMS.orderRoom(order.id)).emit(SOCKET_EVENTS.ORDER_UPDATED, {
    order: redactOrderForCustomerRoom(order),
    timestamp: now,
  });
}

export function emitOrderStatusChanged(io, payload) {
  if (!io || !payload) return;
  const now = new Date().toISOString();
  const staffPayload = { ...payload, timestamp: now };
  const customerPayload = {
    orderId: payload.orderId,
    orderCode: payload.orderCode,
    fromStatus: payload.fromStatus,
    toStatus: payload.toStatus,
    order: redactOrderForCustomerRoom(payload.order),
    timestamp: now,
  };

  io.to(SOCKET_ROOMS.ADMIN_COUNTER)
    .to(SOCKET_ROOMS.PRINT_QUEUE)
    .emit(SOCKET_EVENTS.ORDER_STATUS_CHANGED, staffPayload);
  if (payload.orderId) {
    io.to(SOCKET_ROOMS.orderRoom(payload.orderId)).emit(
      SOCKET_EVENTS.ORDER_STATUS_CHANGED,
      customerPayload
    );
  }
}

export function emitOrderDeleted(io, orderId) {
  if (!io || !orderId) return;
  const payload = {
    orderId,
    timestamp: new Date().toISOString(),
  };
  io.to(SOCKET_ROOMS.ADMIN_COUNTER)
    .to(SOCKET_ROOMS.PRINT_QUEUE)
    .emit(SOCKET_EVENTS.ORDER_DELETED, payload);
  io.to(SOCKET_ROOMS.orderRoom(orderId)).emit(SOCKET_EVENTS.ORDER_DELETED, payload);
}

export function emitPrintJobEvent(io, eventName, payload) {
  if (!io || !eventName) return;
  const eventPayload = {
    ...payload,
    timestamp: new Date().toISOString(),
  };
  io.to(SOCKET_ROOMS.PRINT_QUEUE)
    .to(SOCKET_ROOMS.ADMIN_COUNTER)
    .emit(eventName, eventPayload);
}
