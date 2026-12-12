import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { ApiError, forbidden } from '../lib/http';

/**
 * CSRF defence in depth: the session cookie is SameSite=Lax, and in addition every
 * state-changing request must come from an allowed Origin (or same origin when proxied).
 */
export function originCheck(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) {
    // Non-browser clients (curl, tests) do not send Origin; cookies are still SameSite-protected.
    return next();
  }
  const normalized = origin.replace(/\/$/, '');
  const host = req.get('x-forwarded-host') || req.get('host');
  const sameOrigin = host && (normalized === `https://${host}` || normalized === `http://${host}`);
  if (sameOrigin || env.allowedOrigins.includes(normalized)) return next();
  next(forbidden('Request origin not allowed.'));
}

const limiterHandler = (_req: Request, _res: Response, next: NextFunction) =>
  next(new ApiError(429, 'Too many attempts. Please wait a few minutes and try again.', 'RATE_LIMITED'));

const skip = () => env.isTest;

export const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, handler: limiterHandler, skip });
export const sensitiveLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, handler: limiterHandler, skip });
export const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, handler: limiterHandler, skip });
export const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 300, handler: limiterHandler, skip });
