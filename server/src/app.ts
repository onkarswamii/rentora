import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { env } from './config/env';
import { ApiError } from './lib/http';
import { logger } from './lib/logger';
import { loadSession } from './middleware/auth';
import { apiLimiter, originCheck } from './middleware/security';
import { PUBLIC_UPLOAD_DIR } from './services/storage';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import studentRoutes from './routes/students';
import ownerRoutes from './routes/owners';
import propertyRoutes from './routes/properties';
import roommateRoutes from './routes/roommates';
import connectionRoutes from './routes/connections';
import messageRoutes from './routes/messages';
import notificationRoutes from './routes/notifications';
import favouriteRoutes from './routes/favourites';
import verificationRoutes from './routes/verifications';
import reportRoutes from './routes/reports';
import adminRoutes from './routes/admin';
import { metaRouter, contactRouter } from './routes/meta';

export function createApp() {
  const app = express();
  if (env.TRUST_PROXY) app.set('trust proxy', Number(env.TRUST_PROXY) || 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.allowedOrigins, credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(cookieParser());

  // Public images only (profile + property photos). Verification documents live elsewhere.
  app.use('/uploads', express.static(PUBLIC_UPLOAD_DIR, { maxAge: '7d', index: false, dotfiles: 'deny' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

  app.use('/api', apiLimiter, originCheck, loadSession);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/owners', ownerRoutes);
  app.use('/api/properties', propertyRoutes);
  app.use('/api/roommates', roommateRoutes);
  app.use('/api/connections', connectionRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/favourites', favouriteRoutes);
  app.use('/api/verifications', verificationRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/contact', contactRouter);
  app.use('/api/meta', metaRouter);

  app.use('/api', (_req, _res, next) => next(new ApiError(404, 'Endpoint not found.', 'NOT_FOUND')));

  // Centralised error handler: consistent JSON shape, no stack traces or internals leaked.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
    }
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE' ? 'Each file must be 5 MB or smaller.' : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? 'Too many files.' : 'Upload failed.';
      return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') return res.status(409).json({ error: { code: 'CONFLICT', message: 'That record already exists.' } });
      if (err.code === 'P2025') return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
    }
    if ((err as any)?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed request body.' } });
    if ((err as any)?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Request is too large.' } });
    logger.error('Unhandled error', { path: req.path, method: req.method, error: (err as Error)?.message, stack: env.isProd ? undefined : (err as Error)?.stack });
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Please try again.' } });
  });

  return app;
}

export default createApp();
