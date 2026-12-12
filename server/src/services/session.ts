import crypto from 'node:crypto';
import type { Response } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';

export const SESSION_COOKIE = 'rentora_sid';
const DAY = 24 * 60 * 60 * 1000;
const PERSISTENT_TTL = 30 * DAY;
const SHORT_TTL = 1 * DAY;

export const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('base64url');

export async function createSession(res: Response, userId: string, remember: boolean, userAgent?: string) {
  const token = randomToken();
  const ttl = remember ? PERSISTENT_TTL : SHORT_TTL;
  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      persistent: remember,
      expiresAt: new Date(Date.now() + ttl),
      userAgent: userAgent?.slice(0, 250),
    },
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    // Without "remember me" this is a browser-session cookie (server still expires it after 24h).
    ...(remember ? { maxAge: ttl } : {}),
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: env.isProd, sameSite: 'lax', path: '/' });
}

export async function findSession(token: string) {
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, role: true, status: true, email: true, fullName: true } } },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  // Touch occasionally (avoid a write on every request).
  if (Date.now() - session.lastUsedAt.getTime() > 10 * 60 * 1000) {
    prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return session;
}

export async function destroySession(token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

// ── Short-lived signed tokens for the WebSocket handshake (the socket may live on another domain) ──
export function signSocketToken(userId: string) {
  const exp = Date.now() + 5 * 60 * 1000;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', env.SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySocketToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = crypto.createHmac('sha256', env.SESSION_SECRET).update(`${userId}.${exp}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}
