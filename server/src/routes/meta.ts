import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, query } from '../lib/http';
import { env } from '../config/env';
import { emailSchema, nameSchema } from '../lib/validators';
import { sensitiveLimiter } from '../middleware/security';

export const metaRouter = Router();

metaRouter.get('/config', (_req, res) => {
  res.json({
    emailConfigured: env.emailConfigured,
    listingModeration: env.moderationEnabled,
    paymentsActive: false, // no payment provider is configured; nothing can be charged
    storage: env.STORAGE_DRIVER,
  });
});

metaRouter.get('/colleges', async (_req, res) => {
  const items = await prisma.college.findMany({
    where: { isActive: true },
    orderBy: [{ name: 'asc' }],
    select: { id: true, name: true, shortName: true, city: true, location: { select: { id: true, name: true } } },
  });
  res.json({ items });
});

metaRouter.get('/locations', async (req, res) => {
  const { q } = query(req, z.object({ q: z.string().trim().max(60).optional() }));
  const items = await prisma.location.findMany({
    where: { isActive: true, ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }] } : {}) },
    orderBy: [{ name: 'asc' }],
    select: { id: true, name: true, city: true, slug: true },
  });
  res.json({ items });
});

metaRouter.get('/plans', async (_req, res) => {
  const items = await prisma.subscriptionPlan.findMany({ orderBy: { pricePaise: 'asc' } });
  res.json({ items, paymentsActive: false });
});

export const contactRouter = Router();

contactRouter.post('/', sensitiveLimiter, async (req, res) => {
  const data = body(
    req,
    z.object({
      name: nameSchema,
      email: emailSchema,
      subject: z.string().trim().min(3, 'Enter a subject.').max(150),
      message: z.string().trim().min(10, 'Message should be at least 10 characters.').max(4000),
      category: z.enum(['GENERAL', 'PROBLEM', 'LISTING', 'ACCOUNT', 'SAFETY']).default('GENERAL'),
    }),
  );
  const m = await prisma.contactMessage.create({ data: { ...data, userId: req.user?.id ?? null } });
  res.status(201).json({ id: m.id });
});
