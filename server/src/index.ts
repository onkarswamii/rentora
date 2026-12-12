import http from 'node:http';
import { env } from './config/env';
import { createApp } from './app';
import { initRealtime } from './services/realtime';
import { prisma } from './lib/prisma';
import { logger } from './lib/logger';

const app = createApp();

if (!process.env.VERCEL) {
  const server = http.createServer(app);
  initRealtime(server);

  server.listen(env.PORT, () => logger.info(`Rentora API listening on :${env.PORT}`, { env: env.NODE_ENV }));

  // Periodically purge expired sessions and tokens.
  setInterval(
    () => {
      const now = new Date();
      prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => {});
      prisma.authToken.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => {});
    },
    60 * 60 * 1000,
  ).unref();

  const shutdown = () => {
    server.close(() => prisma.$disconnect().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
