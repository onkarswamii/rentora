import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, badRequest } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { imageUpload, savePublicImage, deleteStored } from '../services/storage';
import { loadMe } from './auth';
import { writeLimiter } from '../middleware/security';

const router = Router();

router.put('/me', requireRole('OWNER'), writeLimiter, async (req, res) => {
  const data = body(
    req,
    z.object({
      displayName: z.string().trim().min(2, 'Enter a display name.').max(80),
      ownerType: z.enum(['INDIVIDUAL', 'BROKER', 'PG_OPERATOR']),
      bio: z.string().trim().max(600).nullable().optional().transform((v) => v || null),
    }),
  );
  const user = me(req);
  await prisma.ownerProfile.update({ where: { userId: user.id }, data });
  res.json({ user: await loadMe(user.id) });
});

router.post('/me/photo', requireRole('OWNER'), writeLimiter, imageUpload(1).single('photo'), async (req, res) => {
  if (!req.file) throw badRequest('Choose a photo to upload.');
  const user = me(req);
  const profile = await prisma.ownerProfile.findUniqueOrThrow({ where: { userId: user.id } });
  const saved = await savePublicImage(req.file, 'profiles');
  await prisma.ownerProfile.update({ where: { id: profile.id }, data: { photoUrl: saved.url, photoKey: saved.key } });
  await deleteStored(profile.photoKey);
  res.json({ user: await loadMe(user.id) });
});

/** Owner dashboard overview — all figures come from the database. */
router.get('/dashboard', requireRole('OWNER'), async (req, res) => {
  const ownerId = me(req).id;
  const [total, active, pending, rejected, rented, unavailable, enquiries, views, recentEnquiries] = await Promise.all([
    prisma.property.count({ where: { ownerId, status: { not: 'REMOVED' } } }),
    prisma.property.count({ where: { ownerId, status: 'APPROVED', availability: 'AVAILABLE' } }),
    prisma.property.count({ where: { ownerId, status: 'PENDING' } }),
    prisma.property.count({ where: { ownerId, status: 'REJECTED' } }),
    prisma.property.count({ where: { ownerId, availability: 'RENTED', status: { not: 'REMOVED' } } }),
    prisma.property.count({ where: { ownerId, availability: 'UNAVAILABLE', status: { not: 'REMOVED' } } }),
    prisma.propertyEnquiry.count({ where: { property: { ownerId } } }),
    prisma.property.aggregate({ where: { ownerId }, _sum: { viewCount: true } }),
    prisma.propertyEnquiry.findMany({
      where: { property: { ownerId } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        property: { select: { id: true, title: true } },
        student: { select: { id: true, studentProfile: { select: { displayName: true, photoUrl: true, verificationStatus: true } } } },
      },
    }),
  ]);
  res.json({
    stats: { total, active, pending, rejected, rented, unavailable, enquiries, views: views._sum.viewCount ?? 0 },
    recentEnquiries: recentEnquiries.map((e) => ({
      id: e.id,
      conversationId: e.conversationId,
      message: e.message,
      createdAt: e.createdAt,
      property: e.property,
      student: {
        id: e.student.id,
        displayName: e.student.studentProfile?.displayName ?? 'Student',
        photoUrl: e.student.studentProfile?.photoUrl ?? null,
        verified: e.student.studentProfile?.verificationStatus === 'VERIFIED',
      },
    })),
  });
});

export default router;
