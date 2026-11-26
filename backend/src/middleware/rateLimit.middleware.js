import { AppError } from '../utils/response.js';

const stores = new Map();

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter({
  name = 'default',
  windowMs = 60 * 1000,
  max = 60,
  skipSuccessfulRequests = false,
  message = 'Too many requests, please try again later.',
  code = 'RATE_LIMIT_EXCEEDED',
  keyGenerator = null,
} = {}) {
  const hits = new Map();
  stores.set(name, hits);

  const pruneTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 60 * 1000));

  if (typeof pruneTimer.unref === 'function') {
    pruneTimer.unref();
  }

  return (req, res, next) => {
    const now = Date.now();
    const key = String(keyGenerator ? keyGenerator(req) : `${name}:${getClientIp(req)}`);

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
      return next(new AppError(message, 429, code));
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (skipSuccessfulRequests) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          const current = hits.get(key);
          if (current && current.count > 0) {
            current.count -= 1;
          }
        }
      });
    }

    return next();
  };
}

export function clearRateLimitStore(name) {
  if (name) {
    stores.get(name)?.clear();
    return;
  }
  for (const map of stores.values()) {
    map.clear();
  }
}

export const authRateLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: 'Too many failed authentication attempts. Please wait 15 minutes and try again.',
  code: 'RATE_LIMIT_EXCEEDED',
});

export const writeRateLimiter = createRateLimiter({
  name: 'write',
  windowMs: 60 * 1000,
  max: 40,
  message: 'Too many uploads or selection submissions. Please slow down slightly.',
  code: 'RATE_LIMIT_EXCEEDED',
});

export const apiRateLimiter = createRateLimiter({
  name: 'api',
  windowMs: 60 * 1000,
  max: 400,
  message: 'Too many API requests from this device.',
  code: 'RATE_LIMIT_EXCEEDED',
});
