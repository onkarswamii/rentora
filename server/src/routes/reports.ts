import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, badRequest, conflict, notFound } from '../lib/http';
import { requireAuth, me } from '../middleware/auth';
import { idSchema } from '../lib/validators';
import { sensitiveLimiter } from '../middleware/security';

const router = Router();
router.use(requireAuth);

const REASONS = ['SPAM', 'SCAM_OR_FRAUD', 'FAKE_PROFILE', 'FAKE_LISTING', 'HARASSMENT', 'INAPPROPRIATE_CONTENT', 'MISLEADING_INFORMATION', 'OTHER'] as const;
const details = z.string().trim().max(1000).optional().transform((v) => v || null);

router.post('/users', sensitiveLimiter, async (req, res) => {
  const data = body(req, z.object({ reportedUserId: idSchema, reason: z.enum(REASONS), details, messageId: idSchema.optional() }));
  const uid = me(req).id;
  if (data.reportedUserId === uid) throw badRequest('You cannot report yourself.');
  const target = await prisma.user.findUnique({ where: { id: data.reportedUserId } });
  if (!target || target.role === 'ADMIN') throw notFound('User not found.');
  if (data.messageId) {
    // The reporter must be a participant of the conversation containing that message.
    const msg = await prisma.message.findUnique({ where: { id: data.messageId }, include: { conversation: { include: { participants: true } } } });
    if (!msg || msg.senderId !== data.reportedUserId || !msg.conversation.participants.some((p) => p.userId === uid))
      throw notFound('Message not found.');
  }
  const dup = await prisma.userReport.findFirst({
    where: { reporterId: uid, reportedUserId: data.reportedUserId, messageId: data.messageId ?? null, status: { in: ['OPEN', 'INVESTIGATING'] } },
  });
  if (dup) throw conflict('You have already reported this. Our team is reviewing it.');
  const r = await prisma.userReport.create({ data: { ...data, messageId: data.messageId ?? null, reporterId: uid } });
  res.status(201).json({ id: r.id });
});

router.post('/properties', sensitiveLimiter, async (req, res) => {
  const data = body(req, z.object({ propertyId: idSchema, reason: z.enum(REASONS), details }));
  const uid = me(req).id;
  const p = await prisma.property.findUnique({ where: { id: data.propertyId } });
  if (!p) throw notFound('Listing not found.');
  if (p.ownerId === uid) throw badRequest('You cannot report your own listing.');
  const dup = await prisma.propertyReport.findFirst({ where: { reporterId: uid, propertyId: data.propertyId, status: { in: ['OPEN', 'INVESTIGATING'] } } });
  if (dup) throw conflict('You have already reported this listing. Our team is reviewing it.');
  const r = await prisma.propertyReport.create({ data: { ...data, reporterId: uid } });
  res.status(201).json({ id: r.id });
});

export default router;
