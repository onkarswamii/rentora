import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { prisma } from '../lib/prisma';
import { body, badRequest, notFound, param } from '../lib/http';
import { requireAuth, me } from '../middleware/auth';
import { idSchema, nameSchema, phoneSchema } from '../lib/validators';
import { clearSessionCookie } from '../services/session';
import { deleteStored } from '../services/storage';
import { loadMe } from './auth';
import { sensitiveLimiter } from '../middleware/security';

const router = Router();
router.use(requireAuth);

router.patch('/me', async (req, res) => {
  const data = body(req, z.object({ fullName: nameSchema.optional(), phone: phoneSchema.optional() }));
  await prisma.user.update({ where: { id: me(req).id }, data });
  res.json({ user: await loadMe(me(req).id) });
});

/**
 * Account deletion: personal data is erased/anonymised, sessions revoked, photos deleted,
 * listings removed and the profile hidden. The row is kept (deactivated) so that messages,
 * reports and moderation history stay consistent for the other party and for safety review.
 */
router.delete('/me', sensitiveLimiter, async (req, res) => {
  const { password } = body(req, z.object({ password: z.string().min(1, 'Enter your password to confirm.') }));
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: me(req).id },
    include: { studentProfile: true, ownerProfile: true, properties: { include: { images: true } } },
  });
  if (u.role === 'ADMIN') throw badRequest('Administrator accounts cannot be deleted here.');
  if (!(await bcrypt.compare(password, u.passwordHash)))
    throw badRequest('Password is incorrect.', { fields: { password: 'Password is incorrect.' } });

  const verificationDocs = await prisma.verificationRequest.findMany({ where: { userId: u.id }, select: { documentKey: true } });
  const anonEmail = `deleted-${u.id}@deleted.rentora.invalid`;
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId: u.id } }),
    prisma.authToken.deleteMany({ where: { userId: u.id } }),
    prisma.savedProperty.deleteMany({ where: { userId: u.id } }),
    prisma.savedStudent.deleteMany({ where: { OR: [{ userId: u.id }, { savedUserId: u.id }] } }),
    prisma.connectionRequest.updateMany({ where: { OR: [{ senderId: u.id }, { receiverId: u.id }], status: { in: ['PENDING', 'ACCEPTED'] } }, data: { status: 'REMOVED' } }),
    prisma.notification.deleteMany({ where: { userId: u.id } }),
    prisma.verificationRequest.updateMany({ where: { userId: u.id }, data: { documentKey: null, collegeEmail: null, studentIdNumber: null } }),
    prisma.property.updateMany({ where: { ownerId: u.id }, data: { status: 'REMOVED', availability: 'UNAVAILABLE', addressLine: '[deleted]' } }),
    ...(u.studentProfile
      ? [
          prisma.studentProfile.update({
            where: { id: u.studentProfile.id },
            data: { displayName: 'Deleted user', photoUrl: null, photoKey: null, bio: null, currentLocation: null, gender: null, visibility: 'HIDDEN', lookingForRoommate: false, showOnHomePage: false },
          }),
        ]
      : []),
    ...(u.ownerProfile ? [prisma.ownerProfile.update({ where: { id: u.ownerProfile.id }, data: { displayName: 'Deleted user', bio: null, photoUrl: null, photoKey: null } })] : []),
    prisma.user.update({
      where: { id: u.id },
      data: {
        status: 'DEACTIVATED',
        statusReason: 'Deleted by user',
        email: anonEmail,
        fullName: 'Deleted user',
        phone: null,
        passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 4),
      },
    }),
  ]);
  await Promise.all([
    deleteStored(u.studentProfile?.photoKey),
    deleteStored(u.ownerProfile?.photoKey),
    ...verificationDocs.map((d) => deleteStored(d.documentKey)),
    ...u.properties.flatMap((p) => p.images.map((i) => deleteStored(i.storageKey))),
  ]);
  await prisma.propertyImage.deleteMany({ where: { property: { ownerId: u.id } } });
  clearSessionCookie(res);
  res.json({ ok: true });
});

// ── Blocking ──

router.get('/blocks', async (req, res) => {
  const rows = await prisma.block.findMany({
    where: { blockerId: me(req).id },
    include: { blocked: { select: { id: true, role: true, studentProfile: { select: { displayName: true } }, ownerProfile: { select: { displayName: true } } } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({
    items: rows.map((b) => ({
      userId: b.blocked.id,
      displayName: b.blocked.studentProfile?.displayName ?? b.blocked.ownerProfile?.displayName ?? 'User',
      blockedAt: b.createdAt,
    })),
  });
});

router.post('/blocks', async (req, res) => {
  const { userId } = body(req, z.object({ userId: idSchema }));
  const uid = me(req).id;
  if (userId === uid) throw badRequest('You cannot block yourself.');
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.role === 'ADMIN') throw notFound('User not found.');
  await prisma.$transaction([
    prisma.block.upsert({ where: { blockerId_blockedId: { blockerId: uid, blockedId: userId } }, create: { blockerId: uid, blockedId: userId }, update: {} }),
    // Blocking ends any pending/accepted connection.
    prisma.connectionRequest.updateMany({
      where: { OR: [{ senderId: uid, receiverId: userId }, { senderId: userId, receiverId: uid }], status: { in: ['PENDING', 'ACCEPTED'] } },
      data: { status: 'REMOVED' },
    }),
  ]);
  res.json({ blocked: true });
});

router.delete('/blocks/:userId', async (req, res) => {
  await prisma.block.deleteMany({ where: { blockerId: me(req).id, blockedId: param(req, 'userId') } });
  res.json({ blocked: false });
});

// ── Student dashboard aggregate (all from the database) ──
router.get('/me/dashboard', async (req, res) => {
  const uid = me(req).id;
  const [savedProperties, savedStudents, incomingRequests, connections, unreadMessages, unreadNotifications] = await Promise.all([
    prisma.savedProperty.count({ where: { userId: uid } }),
    prisma.savedStudent.count({ where: { userId: uid } }),
    prisma.connectionRequest.count({ where: { receiverId: uid, status: 'PENDING' } }),
    prisma.connectionRequest.count({ where: { status: 'ACCEPTED', OR: [{ senderId: uid }, { receiverId: uid }] } }),
    prisma.message.count({ where: { senderId: { not: uid }, readAt: null, conversation: { participants: { some: { userId: uid } } } } }),
    prisma.notification.count({ where: { userId: uid, readAt: null } }),
  ]);
  res.json({ counts: { savedProperties, savedStudents, incomingRequests, connections, unreadMessages, unreadNotifications } });
});

export default router;
