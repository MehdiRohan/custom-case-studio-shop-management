import { Server } from 'socket.io';
import { ENV } from './constants.js';
import { isOriginAllowedForRequest } from '../utils/helpers.js';

let ioInstance = null;

export function getSocketCorsDelegate() {
  return (req, callback) => {
    const origin = req.headers.origin;
    if (isOriginAllowedForRequest(origin, req)) {
      return callback(null, {
        origin: origin || true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        credentials: true,
      });
    }
    return callback(new Error(`Socket.io CORS rejected origin: ${origin}`));
  };
}

export function getSocketClientIp(socket) {
  if (process.env.TRUST_PROXY === 'true') {
    const cfIp = socket?.handshake?.headers?.['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return cfIp.trim();
    }
    const forwarded = socket?.handshake?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0].trim();
    }
  }
  const rawAddress = socket?.handshake?.address || 'unknown';
  return rawAddress.replace(/^::ffff:/, '');
}

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: getSocketCorsDelegate(),
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (isOriginAllowedForRequest(origin, req)) {
        return callback(null, true);
      }
      return callback(`Origin not allowed: ${origin}`, false);
    },
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    pingTimeout: ENV.SOCKET_PING_TIMEOUT,
    pingInterval: ENV.SOCKET_PING_INTERVAL,
    maxHttpBufferSize: 1e6,
  });

  io.engine.on('connection_error', (err) => {
    console.error('[Socket Engine] Connection error:', {
      code: err.code,
      message: err.message,
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  return ioInstance;
}
