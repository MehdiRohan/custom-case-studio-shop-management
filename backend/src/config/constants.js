import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseOriginList(raw) {
  if (!raw || typeof raw !== 'string') {
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseExpiresInSeconds(raw, fallbackSeconds = 43200) {
  if (!raw || typeof raw !== 'string') return fallbackSeconds;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return secs > 0 ? secs : fallbackSeconds;
  }
  const match = trimmed.match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackSeconds;
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount > 0 ? amount * multipliers[unit] : fallbackSeconds;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const MAX_FILE_SIZE_MB = parsePositiveInt(process.env.MAX_FILE_SIZE_MB, 15);
const UPLOAD_DIR = path.resolve(ROOT_DIR, process.env.UPLOAD_DIR || './uploads');
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

export const ENV = Object.freeze({
  NODE_ENV,
  IS_PROD: NODE_ENV === 'production',
  IS_DEV: NODE_ENV !== 'production',
  PORT: parsePositiveInt(process.env.PORT, 5000),
  HOST: process.env.HOST || '0.0.0.0',
  CLIENT_URLS: parseOriginList(process.env.CLIENT_URLS),
  ALLOW_LOCAL_NETWORK_CORS: process.env.ALLOW_LOCAL_NETWORK_CORS !== 'false',
  MAX_FILE_SIZE_MB,
  MAX_FILE_SIZE_BYTES: MAX_FILE_SIZE_MB * 1024 * 1024,
  SHOP_NAME: process.env.SHOP_NAME || 'Custom Case Studio',
  CURRENCY_CODE: process.env.CURRENCY_CODE || 'USD',
  CURRENCY_SYMBOL: process.env.CURRENCY_SYMBOL || '$',
  ORDER_CODE_PREFIX: process.env.ORDER_CODE_PREFIX || 'CS',
  JWT_SECRET:
    process.env.JWT_SECRET ||
    (NODE_ENV === 'production' ? '' : 'dev-local-shop-jwt-secret-change-in-production'),
  JWT_EXPIRES_IN,
  JWT_EXPIRES_IN_SECONDS: parseExpiresInSeconds(JWT_EXPIRES_IN, 43200),
  SOCKET_PING_TIMEOUT: parsePositiveInt(process.env.SOCKET_PING_TIMEOUT, 60000),
  SOCKET_PING_INTERVAL: parsePositiveInt(process.env.SOCKET_PING_INTERVAL, 25000),
});

export const PATHS = Object.freeze({
  ROOT_DIR,
  UPLOAD_DIR,
  DESIGNS_DIR: path.join(UPLOAD_DIR, 'designs'),
  PREVIEWS_DIR: path.join(UPLOAD_DIR, 'previews'),
  PRINT_FILES_DIR: path.join(UPLOAD_DIR, 'print-files'),
  CUSTOMER_UPLOADS_DIR: path.join(UPLOAD_DIR, 'customer'),
});

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ORDER_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PRINTING: 'PRINTING',
  READY: 'READY',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

export const VALID_STATUS_TRANSITIONS = Object.freeze({
  [ORDER_STATUS.DRAFT]: [ORDER_STATUS.PENDING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.PRINTING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.PRINTING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PRINTING]: [ORDER_STATUS.READY, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.READY]: [ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.COMPLETED]: [],
  [ORDER_STATUS.CANCELLED]: [],
});

export const ORDER_PRIORITY = Object.freeze({
  NORMAL: 'NORMAL',
  EXPRESS: 'EXPRESS',
});

export const CASE_FINISH = Object.freeze({
  MATTE: 'MATTE',
  GLOSSY: 'GLOSSY',
  CLEAR: 'CLEAR',
  FROSTED: 'FROSTED',
  MAGSAFE: 'MAGSAFE',
  RUGGED: 'RUGGED',
  LEATHER: 'LEATHER',
});

export const DESIGN_SOURCE = Object.freeze({
  CATALOG: 'CATALOG',
  CUSTOMER_UPLOAD: 'CUSTOMER_UPLOAD',
  CUSTOM_TEXT: 'CUSTOM_TEXT',
  COLLAGE: 'COLLAGE',
});

export const STATION_ROLE = Object.freeze({
  KIOSK_TABLET: 'KIOSK_TABLET',
  ADMIN_PC: 'ADMIN_PC',
  PRINT_STATION: 'PRINT_STATION',
});

export const STAFF_ROLE = Object.freeze({
  ADMIN: 'ADMIN',
  OPERATOR: 'OPERATOR',
});

export const SOCKET_ROOMS = Object.freeze({
  ALL_STATIONS: 'stations:all',
  ADMIN_COUNTER: 'stations:admin',
  KIOSK_TABLETS: 'stations:kiosk',
  PRINT_QUEUE: 'stations:print',
  orderRoom: (orderId) => `order:${orderId}`,
});

export const SOCKET_EVENTS = Object.freeze({
  STATION_REGISTER: 'station:register',
  STATION_REGISTERED: 'station:registered',
  STATION_HEARTBEAT: 'station:heartbeat',
  STATION_STATUS_CHANGED: 'station:status_changed',
  STATION_SNAPSHOT: 'station:snapshot',
  ORDER_JOIN_ROOM: 'order:join',
  ORDER_LEAVE_ROOM: 'order:leave',
  ORDER_CREATED: 'order:created',
  ORDER_UPDATED: 'order:updated',
  ORDER_STATUS_CHANGED: 'order:status_changed',
  ORDER_DELETED: 'order:deleted',
  SELECTION_REQUEST_SNAPSHOT: 'selection:request_snapshot',
  SELECTION_SNAPSHOT: 'selection:snapshot',
  SELECTION_UPDATE_STATUS: 'selection:update_status',
  PRINT_JOB_QUEUED: 'print:queued',
  PRINT_JOB_STARTED: 'print:started',
  PRINT_JOB_COMPLETED: 'print:completed',
  CATALOG_UPDATED: 'catalog:updated',
  STOCK_UPDATED: 'stock:updated',
  KIOSK_CART_SYNC: 'kiosk:cart_sync',
  KIOSK_CART_CLEAR: 'kiosk:cart_clear',
  ERROR: 'server:error',
});

export const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
});

export const SHOP_DEFAULTS = Object.freeze({
  ORDER_CODE_PREFIX: ENV.ORDER_CODE_PREFIX,
  CURRENCY_CODE: ENV.CURRENCY_CODE,
  CURRENCY_SYMBOL: ENV.CURRENCY_SYMBOL,
});
