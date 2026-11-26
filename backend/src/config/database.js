import { PrismaClient } from '@prisma/client';
import { ENV } from './constants.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__prismaClient ||
  new PrismaClient({
    log: ENV.IS_DEV ? ['warn', 'error'] : ['error'],
  });

if (ENV.IS_DEV) {
  globalForPrisma.__prismaClient = prisma;
}

export async function connectDatabase() {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('[Database] PostgreSQL connection established.');
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
  console.log('[Database] PostgreSQL connection closed.');
}

export async function checkDatabaseHealth() {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      connected: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: error.message,
    };
  }
}

export default prisma;
