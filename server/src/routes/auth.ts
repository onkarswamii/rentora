import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { body, conflict, badRequest, ApiError, unauthorized } from '../lib/http';
import { emailSchema, passwordSchema, phoneSchema, nameSchema, idSchema } from '../lib/validators';
import { createSession, clearSessionCookie, destroySession, randomToken, sha256, signSocketToken } from '../services/session';
import { sendEmail, type EmailDelivery } from '../services/email';
import { authLimiter, sensitiveLimiter } from '../middleware/security';
import { requireAuth, me } from '../middleware/auth';
import { env } from '../config/env';
import { serializeMe } from '../lib/serialize';

const router = Router();
const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
// Used to keep login timing similar for unknown emails.
const DUMMY_HASH = bcrypt.hashSync('rentora-timing-dummy', BCRYPT_ROUNDS);

const registerSchema = z
  .object({
    role: z.enum(['STUDENT', 'OWNER']),
    fullName: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { message: 'You must accept the terms and privacy policy.' }),
    // student-only
    collegeId: idSchema.optional().nullable(),
    collegeOther: z.string().trim().max(120).optional().nullable(),
    course: z.string().trim().max(100).optional().nullable(),
    yearOfStudy: z.coerce.number().int().min(1).max(7).optional().nullable(),
    gender: z.enum(['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']).optional().nullable(),
    currentLocation: z.string().trim().max(120).optional().nullable(),
    preferredLocationId: idSchema.optional().nullable(),
    // owner-only
    ownerType: z.enum(['INDIVIDUAL', 'BROKER', 'PG_OPERATOR']).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
    if (v.role === 'STUDENT') {
      if (!v.collegeId && !v.collegeOther) ctx.addIssue({ code: 'custom', path: ['collegeId'], message: 'Select your college.' });
      if (!v.course) ctx.addIssue({ code: 'custom', path: ['course'], message: 'Enter your course.' });
      if (!v.yearOfStudy) ctx.addIssue({ code: 'custom', path: ['yearOfStudy'], message: 'Select your year of study.' });
      if (!v.currentLocation) ctx.addIssue({ code: 'custom', path: ['currentLocation'], message: 'Enter your current location.' });
      if (!v.preferredLocationId)
        ctx.addIssue({ code: 'custom', path: ['preferredLocationId'], message: 'Select a preferred accommodation area.' });
    }
  });

async function issueEmailVerification(userId: string, email: string): Promise<{ delivery: EmailDelivery; devLink?: string }> {
  const token = randomToken();
  await prisma.authToken.create({
    data: { userId, type: 'EMAIL_VERIFICATION', tokenHash: sha256(token), expiresAt: new Date(Date.now() + 48 * 3600_000) },
  });
  const link = `${env.APP_URL}/verify-email?token=${token}`;
  const delivery = await sendEmail(
    email,
    'Verify your Rentora email',
    `Welcome to Rentora!\n\nConfirm your email address by opening this link (valid for 48 hours):\n${link}\n\nIf you did not create an account, ignore this email.`,
  );
  return { delivery, devLink: env.exposeDevLinks && delivery !== 'sent' ? link : undefined };
}

router.post('/register', authLimiter, async (req, res) => {
  const data = body(req, registerSchema);
  const exists = await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } });
  if (exists) throw conflict('An account with this email already exists. Try logging in instead.');

  if (data.collegeId && !(await prisma.college.findUnique({ where: { id: data.collegeId } })))
    throw badRequest('Select a valid college.', { fields: { collegeId: 'Select a valid college.' } });
  if (data.preferredLocationId && !(await prisma.location.findUnique({ where: { id: data.preferredLocationId } })))
    throw badRequest('Select a valid area.', { fields: { preferredLocationId: 'Select a valid area.' } });

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const displayName = data.fullName.split(/\s+/)[0];

  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        role: data.role,
        fullName: data.fullName,
        phone: data.phone,
        termsAcceptedAt: new Date(),
        ...(data.role === 'STUDENT'
          ? {
              studentProfile: {
                create: {
                  displayName,
                  collegeId: data.collegeId ?? null,
                  collegeOther: data.collegeId ? null : data.collegeOther,
                  course: data.course,
                  yearOfStudy: data.yearOfStudy,
                  gender: data.gender ?? null,
                  currentLocation: data.currentLocation,
                  preferredLocationId: data.preferredLocationId,
                  preference: { create: {} },
                },
              },
            }
          : { ownerProfile: { create: { displayName: data.fullName, ownerType: data.ownerType ?? 'INDIVIDUAL' } } }),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
      throw conflict('An account with this email already exists. Try logging in instead.');
    throw err;
  }

  const verification = await issueEmailVerification(user.id, user.email);
  await createSession(res, user.id, false, req.get('user-agent'));
  const full = await loadMe(user.id);
  res.status(201).json({ user: full, emailVerification: verification.delivery, devVerificationLink: verification.devLink });
});

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.').max(128), remember: z.boolean().optional() });

router.post('/login', authLimiter, async (req, res) => {
  const { email, password, remember } = body(req, loginSchema);
  const user = await prisma.user.findUnique({ where: { email } });
  // Always run bcrypt to keep timing similar for unknown emails.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new ApiError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
  if (user.status === 'SUSPENDED')
    throw new ApiError(403, 'This account has been suspended. Contact support if you think this is a mistake.', 'ACCOUNT_SUSPENDED');
  if (user.status === 'DEACTIVATED') throw new ApiError(403, 'This account has been deleted.', 'ACCOUNT_DEACTIVATED');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(res, user.id, Boolean(remember), req.get('user-agent'));
  res.json({ user: await loadMe(user.id) });
});

router.post('/logout', async (req, res) => {
  if (req.sessionToken) await destroySession(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', async (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: await loadMe(req.user.id) });
});

router.get('/socket-token', requireAuth, (req, res) => {
  res.json({ token: signSocketToken(me(req).id) });
});

router.post('/forgot-password', sensitiveLimiter, async (req, res) => {
  const { email } = body(req, z.object({ email: emailSchema }));
  const user = await prisma.user.findUnique({ where: { email } });
  let devLink: string | undefined;
  let delivery: EmailDelivery = env.emailConfigured ? 'sent' : 'not_configured';
  if (user && user.status === 'ACTIVE') {
    await prisma.authToken.updateMany({ where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null }, data: { usedAt: new Date() } });
    const token = randomToken();
    await prisma.authToken.create({
      data: { userId: user.id, type: 'PASSWORD_RESET', tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) },
    });
    const link = `${env.APP_URL}/reset-password?token=${token}`;
    delivery = await sendEmail(
      user.email,
      'Reset your Rentora password',
      `We received a request to reset your Rentora password.\n\nOpen this link within 1 hour to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    );
    if (env.exposeDevLinks && delivery !== 'sent') devLink = link;
  }
  // Same response whether or not the account exists (no account enumeration).
  res.json({ ok: true, emailDelivery: delivery === 'failed' ? 'sent' : delivery, devResetLink: devLink });
});

const resetSchema = z
  .object({ token: z.string().min(20).max(200), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' });

router.post('/reset-password', sensitiveLimiter, async (req, res) => {
  const { token, password } = body(req, resetSchema);
  const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date())
    throw badRequest('This reset link is invalid or has expired. Request a new one.');
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: record.userId } }), // sign out everywhere
  ]);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.post('/verify-email', async (req, res) => {
  const { token } = body(req, z.object({ token: z.string().min(20).max(200) }));
  const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== 'EMAIL_VERIFICATION' || record.usedAt || record.expiresAt < new Date())
    throw badRequest('This verification link is invalid or has expired.');
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
    prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
  ]);
  res.json({ ok: true });
});

router.post('/resend-verification', requireAuth, sensitiveLimiter, async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: me(req).id } });
  if (u.emailVerifiedAt) return res.json({ ok: true, alreadyVerified: true });
  const v = await issueEmailVerification(u.id, u.email);
  res.json({ ok: true, emailDelivery: v.delivery, devVerificationLink: v.devLink });
});

router.post('/change-password', requireAuth, sensitiveLimiter, async (req, res) => {
  const data = body(
    req,
    z
      .object({ currentPassword: z.string().min(1), password: passwordSchema, confirmPassword: z.string() })
      .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' }),
  );
  const u = await prisma.user.findUniqueOrThrow({ where: { id: me(req).id } });
  if (!(await bcrypt.compare(data.currentPassword, u.passwordHash)))
    throw badRequest('Current password is incorrect.', { fields: { currentPassword: 'Current password is incorrect.' } });
  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({ where: { id: u.id }, data: { passwordHash } }),
    // Sign out other devices, keep this one.
    prisma.session.deleteMany({ where: { userId: u.id, NOT: { tokenHash: sha256(req.sessionToken ?? '') } } }),
  ]);
  res.json({ ok: true });
});

export async function loadMe(userId: string) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      studentProfile: { include: { preference: true, college: true, preferredLocation: true } },
      ownerProfile: true,
    },
  });
  if (!u) throw unauthorized();
  return serializeMe(u);
}

export default router;
