import { PrismaClient } from '@prisma/client';
import { env } from './env';

/**
 * Single PrismaClient instance for the process. A module-level singleton
 * (cached on globalThis in dev) prevents connection-pool exhaustion from
 * hot-reload re-instantiation.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.isProduction ? ['error'] : ['warn', 'error'],
  });

if (!env.isProduction) {
  globalForPrisma.prisma = prisma;
}
