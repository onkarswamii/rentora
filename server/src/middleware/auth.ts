import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { findSession, SESSION_COOKIE, clearSessionCookie } from '../services/session';
import { forbidden, unauthorized, ApiError } from '../lib/http';

export interface AuthUser {
  id: string;
  role: Role;
  email: string;
  fullName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionToken?: string;
    }
  }
}

/** Attaches req.user when a valid session cookie is present. Never throws for anonymous users. */
export async function loadSession(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== 'string') return next();
  const session = await findSession(token);
  if (!session) {
    clearSessionCookie(res);
    return next();
  }
  if (session.user.status !== 'ACTIVE') {
    clearSessionCookie(res);
    return next(new ApiError(403, 'This account is not active. Contact support if you think this is a mistake.', 'ACCOUNT_INACTIVE'));
  }
  req.user = { id: session.user.id, role: session.user.role, email: session.user.email, fullName: session.user.fullName };
  req.sessionToken = token;
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized());
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** Helper for handlers: returns the authenticated user or throws 401. */
export function me(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
