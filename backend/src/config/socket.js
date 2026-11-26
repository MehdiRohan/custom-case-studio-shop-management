import { Server } from 'socket.io';
import { ENV } from './constants.js';
import { isLocalNetworkOrigin } from '../utils/helpers.js';

let ioInstance = null;

export function getSocketCorsConfig() {
  return {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (ENV.CLIENT_URLS.includes(origin)) return callback(null, true);
      if (ENV.IS_DEV && ENV.ALLOW_LOCAL_NETWORK_CORS && isLocalNetworkOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Socket.io CORS rejected origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  };
}

export function getSocketClientIp(socket) {
  if (process.env.TRUST_PROXY === 'true') {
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
    cors: getSocketCorsConfig(),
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
