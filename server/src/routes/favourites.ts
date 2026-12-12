import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { notFound, param, badRequest } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { publicProperty, propertyInclude, publicStudent, studentInclude } from '../lib/serialize';
import { blockedIds } from '../services/social';

const router = Router();
router.use(requireRole('STUDENT'));

router.get('/properties', async (req, res) => {
  const rows = await prisma.savedProperty.findMany({
    where: { userId: me(req).id },
    orderBy: { createdAt: 'desc' },
    include: { property: { include: propertyInclude } },
  });
  res.json({
    items: rows.map((r) => ({
      savedAt: r.createdAt,
      // Listings that were rented/removed stay in the list but are flagged.
      unavailable: r.property.status !== 'APPROVED' || r.property.availability !== 'AVAILABLE',
      property: { ...publicProperty(r.property), description: undefined, saved: true },
    })),
  });
});

router.put('/properties/:id', async (req, res) => {
  const propertyId = param(req, 'id');
  const p = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!p || p.status !== 'APPROVED') throw notFound('Listing not found.');
  // upsert makes the call idempotent and the unique constraint prevents duplicates.
  await prisma.savedProperty.upsert({
    where: { userId_propertyId: { userId: me(req).id, propertyId } },
    create: { userId: me(req).id, propertyId },
    update: {},
  });
  res.json({ saved: true });
});

router.delete('/properties/:id', async (req, res) => {
  await prisma.savedProperty.deleteMany({ where: { userId: me(req).id, propertyId: param(req, 'id') } });
  res.json({ saved: false });
});

router.get('/students', async (req, res) => {
  const uid = me(req).id;
  const hidden = await blockedIds(uid);
  const rows = await prisma.savedStudent.findMany({
    where: { userId: uid, savedUserId: { notIn: hidden } },
    orderBy: { createdAt: 'desc' },
    include: { savedUser: { select: { status: true, studentProfile: { include: studentInclude } } } },
  });
  res.json({
    items: rows
      .filter((r) => r.savedUser.status === 'ACTIVE' && r.savedUser.studentProfile && r.savedUser.studentProfile.visibility !== 'HIDDEN')
      .map((r) => ({ savedAt: r.createdAt, student: { ...publicStudent(r.savedUser.studentProfile!), preference: undefined } })),
  });
});

router.put('/students/:userId', async (req, res) => {
  const target = param(req, 'userId');
  const uid = me(req).id;
  if (target === uid) throw badRequest('You cannot save your own profile.');
  const p = await prisma.studentProfile.findUnique({ where: { userId: target } });
  if (!p || p.visibility === 'HIDDEN') throw notFound('Student not found.');
  await prisma.savedStudent.upsert({
    where: { userId_savedUserId: { userId: uid, savedUserId: target } },
    create: { userId: uid, savedUserId: target },
    update: {},
  });
  res.json({ saved: true });
});

router.delete('/students/:userId', async (req, res) => {
  await prisma.savedStudent.deleteMany({ where: { userId: me(req).id, savedUserId: param(req, 'userId') } });
  res.json({ saved: false });
});

export default router;
