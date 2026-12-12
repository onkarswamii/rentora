import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { notFound, param, query } from '../lib/http';
import { requireAuth, me } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const { unreadOnly, take } = query(req, z.object({ unreadOnly: z.enum(['true', 'false']).optional(), take: z.coerce.number().int().min(1).max(100).default(30) }));
  const uid = me(req).id;
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: uid, ...(unreadOnly === 'true' ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
    }),
    prisma.notification.count({ where: { userId: uid, readAt: null } }),
  ]);
  res.json({ items, unread });
});

router.post('/read-all', async (req, res) => {
  const { count } = await prisma.notification.updateMany({ where: { userId: me(req).id, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true, marked: count });
});

router.post('/:id/read', async (req, res) => {
  const id = param(req, 'id');
  const { count } = await prisma.notification.updateMany({ where: { id, userId: me(req).id }, data: { readAt: new Date() } });
  if (!count) throw notFound('Notification not found.');
  res.json({ ok: true });
});

export default router;
