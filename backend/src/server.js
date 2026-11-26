import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import { ENV } from './config/constants.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createSocketServer } from './config/socket.js';
import { initializeSocket } from './socket/index.js';
import { getLocalNetworkUrls } from './utils/helpers.js';

const server = http.createServer(app);
const io = createSocketServer(server);

initializeSocket(io);
app.set('io', io);

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);

  io.close(() => {
    console.log('[Socket] Socket.io server closed.');
  });

  server.close(async (err) => {
    if (err) {
      console.error('[Server] HTTP server close error:', err);
      process.exitCode = 1;
    }

    try {
      await disconnectDatabase();
      console.log('[Server] Shutdown complete.');
      process.exit(process.exitCode || 0);
    } catch (dbErr) {
      console.error('[Database] Disconnect error:', dbErr);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (error) => {
  console.error('[Process] Uncaught Exception:', error);
  shutdown('uncaughtException');
});

export async function startServer() {
  if (ENV.IS_PROD) {
    if (
      !ENV.JWT_SECRET ||
      ENV.JWT_SECRET.length < 32 ||
      ENV.JWT_SECRET.includes('change-this-local-shop-jwt-secret-key') ||
      ENV.JWT_SECRET.includes('dev-local-shop')
    ) {
      throw new Error(
        'SECURITY: Refusing to start in production with weak/default JWT_SECRET (min 32 random chars required).'
      );
    }
    if ((process.env.ADMIN_DEFAULT_PIN || '1234') === '1234') {
      throw new Error(
        'SECURITY: Refusing to start in production while ADMIN_DEFAULT_PIN is still 1234.'
      );
    }
  }

  await connectDatabase();

  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      console.error('[Server] Failed to start:', error);
      reject(error);
    });

    server.listen(ENV.PORT, ENV.HOST, () => {
      const lanUrls = getLocalNetworkUrls(ENV.PORT);

      console.log('====================================================');
      console.log(` ${ENV.SHOP_NAME} — Backend Server Ready`);
      console.log(` Environment : ${ENV.NODE_ENV}`);
      console.log(` Local URL   : http://localhost:${ENV.PORT}`);
      if (lanUrls.length > 0) {
        console.log(' LAN URLs (use on Samsung Tab):');
        for (const item of lanUrls) {
          console.log(`   - ${item.name}: ${item.url}`);
        }
      }
      console.log('====================================================');
      resolve(server);
    });
  });
}

const currentFilePath = path.resolve(fileURLToPath(import.meta.url));
const entryFilePath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isDirectExecution =
  process.platform === 'win32'
    ? currentFilePath.toLowerCase() === entryFilePath.toLowerCase()
    : currentFilePath === entryFilePath;

if (isDirectExecution) {
  startServer().catch((error) => {
    console.error('[Startup] Unable to start server:', error.message);
    process.exit(1);
  });
}

export { server, io };
