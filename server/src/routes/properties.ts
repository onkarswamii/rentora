import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { body, query, badRequest, forbidden, notFound, param } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { idSchema, dateSchema, boolish } from '../lib/validators';
import { imageUpload, savePublicImage, deleteStored } from '../services/storage';
import { publicProperty, propertyInclude } from '../lib/serialize';
import { notify } from '../services/notifications';
import { getOrCreateConversation, assertNotBlocked } from '../services/social';
import { emitToUser } from '../services/realtime';
import { env } from '../config/env';
import { writeLimiter } from '../middleware/security';

const router = Router();
const MAX_IMAGES = 12;

export const AMENITIES = [
  'Wi-Fi',
  'Power backup',
  'Water purifier',
  'Washing machine',
  'Refrigerator',
  'Air conditioning',
  'Geyser',
  'Housekeeping',
  'Meals included',
  'Kitchen access',
  'Parking',
  'Lift',
  'Security / CCTV',
  'Study table',
  'Wardrobe',
  'Gym',
] as const;

const PROPERTY_TYPES = ['APARTMENT', 'INDEPENDENT_HOUSE', 'PG', 'HOSTEL', 'SHARED_ROOM', 'STUDIO'] as const;
const FURNISHING = ['FURNISHED', 'SEMI_FURNISHED', 'UNFURNISHED'] as const;

const propertySchema = z
  .object({
    title: z.string().trim().min(8, 'Title should be at least 8 characters.').max(100),
    description: z.string().trim().min(40, 'Describe the property in at least 40 characters.').max(4000),
    addressLine: z.string().trim().min(5, 'Enter the full address.').max(250),
    showExactAddress: z.boolean().default(false),
    locationId: idSchema,
    nearbyCollegeId: idSchema.nullable().optional(),
    landmark: z.string().trim().max(120).nullable().optional().transform((v) => (v === undefined ? undefined : v || null)),
    rent: z.coerce.number().int().min(500, 'Rent looks too low.').max(500000),
    deposit: z.coerce.number().int().min(0).max(2000000),
    maintenance: z.coerce.number().int().min(0).max(100000).nullable().optional(),
    propertyType: z.enum(PROPERTY_TYPES),
    bedrooms: z.coerce.number().int().min(0).max(20),
    bathrooms: z.coerce.number().int().min(0).max(20),
    availableRooms: z.coerce.number().int().min(0).max(50),
    furnishing: z.enum(FURNISHING),
    sharedAccommodation: z.boolean().default(false),
    amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length).default([]),
    rules: z.string().trim().max(2000).nullable().optional().transform((v) => (v === undefined ? undefined : v || null)),
    availableFrom: dateSchema,
  })
  .superRefine((v, ctx) => {
    if (v.availableRooms > Math.max(v.bedrooms, 1) * 4)
      ctx.addIssue({ code: 'custom', path: ['availableRooms'], message: 'Available rooms looks too high for this property.' });
  });

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  locationId: idSchema.optional(),
  collegeId: idSchema.optional(),
  minRent: z.coerce.number().int().min(0).optional(),
  maxRent: z.coerce.number().int().min(0).optional(),
  type: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').filter((t): t is (typeof PROPERTY_TYPES)[number] => (PROPERTY_TYPES as readonly string[]).includes(t)) : undefined)),
  furnishing: z.enum(FURNISHING).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20).optional(),
  moveInBy: dateSchema.optional(),
  shared: boolish.optional(),
  verifiedOwner: boolish.optional(),
  includeUnavailable: boolish.optional(),
  sort: z.enum(['relevant', 'rent_asc', 'rent_desc', 'newest']).default('relevant'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

router.get('/meta/amenities', (_req, res) => res.json({ amenities: AMENITIES }));

router.get('/', async (req, res) => {
  const f = query(req, listQuery);
  const where: Prisma.PropertyWhereInput = { status: 'APPROVED' };
  const and: Prisma.PropertyWhereInput[] = [];
  if (!f.includeUnavailable) where.availability = 'AVAILABLE';
  if (f.locationId) where.locationId = f.locationId;
  if (f.collegeId) where.nearbyCollegeId = f.collegeId;
  if (f.minRent != null || f.maxRent != null) where.rent = { gte: f.minRent, lte: f.maxRent };
  if (f.type?.length) where.propertyType = { in: f.type };
  if (f.furnishing) where.furnishing = f.furnishing;
  if (f.bedrooms != null) where.bedrooms = { gte: f.bedrooms };
  if (f.moveInBy) where.availableFrom = { lte: f.moveInBy };
  if (f.shared != null) where.sharedAccommodation = f.shared;
  if (f.verifiedOwner) where.owner = { ownerProfile: { verificationStatus: 'VERIFIED' } };
  if (f.q) {
    const contains = { contains: f.q, mode: 'insensitive' as const };
    and.push({
      OR: [
        { title: contains },
        { landmark: contains },
        { location: { name: contains } },
        { location: { city: contains } },
        { nearbyCollege: { name: contains } },
        { nearbyCollege: { shortName: contains } },
      ],
    });
  }
  if (and.length) where.AND = and;
  where.owner = { ...(where.owner as object), status: 'ACTIVE' };

  const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
    f.sort === 'rent_asc'
      ? [{ rent: 'asc' }, { createdAt: 'desc' }]
      : f.sort === 'rent_desc'
        ? [{ rent: 'desc' }, { createdAt: 'desc' }]
        : f.sort === 'newest'
          ? [{ createdAt: 'desc' }]
          : [{ isFeatured: 'desc' }, { availableFrom: 'asc' }, { createdAt: 'desc' }];

  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({ where, orderBy, skip: (f.page - 1) * f.pageSize, take: f.pageSize, include: propertyInclude }),
  ]);

  let savedIds: string[] = [];
  if (req.user && rows.length) {
    const saved = await prisma.savedProperty.findMany({
      where: { userId: req.user.id, propertyId: { in: rows.map((r) => r.id) } },
      select: { propertyId: true },
    });
    savedIds = saved.map((s) => s.propertyId);
  }

  res.json({
    items: rows.map((r) => ({ ...publicProperty(r), description: undefined, saved: savedIds.includes(r.id) })),
    page: f.page,
    pageSize: f.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / f.pageSize)),
  });
});

router.get('/featured', async (_req, res) => {
  const rows = await prisma.property.findMany({
    where: { status: 'APPROVED', availability: 'AVAILABLE', owner: { status: 'ACTIVE' } },
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    take: 6,
    include: propertyInclude,
  });
  res.json({ items: rows.map((r) => ({ ...publicProperty(r), description: undefined })) });
});

router.get('/mine', requireRole('OWNER'), async (req, res) => {
  const rows = await prisma.property.findMany({
    where: { ownerId: me(req).id, status: { not: 'REMOVED' } },
    orderBy: { createdAt: 'desc' },
    include: { ...propertyInclude, _count: { select: { enquiries: true, savedBy: true } } },
  });
  res.json({ items: rows.map((r) => publicProperty(r, { isOwner: true })) });
});

async function loadOwned(req: Parameters<typeof me>[0], id: string) {
  const p = await prisma.property.findUnique({ where: { id }, include: { images: true } });
  if (!p || p.status === 'REMOVED') throw notFound('Listing not found.');
  if (p.ownerId !== me(req).id) throw forbidden('You can only manage your own listings.');
  return p;
}

router.get('/:id', async (req, res) => {
  const id = param(req, 'id');
  const p = await prisma.property.findUnique({
    where: { id },
    include: { ...propertyInclude, _count: { select: { enquiries: true, savedBy: true } } },
  });
  if (!p) throw notFound('Listing not found.');
  const isOwner = req.user?.id === p.ownerId;
  const isAdmin = req.user?.role === 'ADMIN';
  const visible = p.status === 'APPROVED' && p.owner.status === 'ACTIVE';
  if (!visible && !isOwner && !isAdmin) throw notFound('Listing not found.');

  if (!isOwner && !isAdmin) {
    await prisma.property.update({ where: { id }, data: { viewCount: { increment: 1 } } });
  }

  let viewer = null;
  if (req.user && req.user.role === 'STUDENT') {
    const [saved, enquiry] = await Promise.all([
      prisma.savedProperty.findUnique({ where: { userId_propertyId: { userId: req.user.id, propertyId: id } } }),
      prisma.propertyEnquiry.findUnique({ where: { propertyId_studentId: { propertyId: id, studentId: req.user.id } } }),
    ]);
    viewer = { saved: Boolean(saved), enquiryConversationId: enquiry?.conversationId ?? null };
  }
  res.json({ property: publicProperty(p, { isOwner, isAdmin }), viewer, isOwner });
});

router.post('/', requireRole('OWNER'), writeLimiter, async (req, res) => {
  const data = body(req, propertySchema);
  if (!(await prisma.location.findUnique({ where: { id: data.locationId } })))
    throw badRequest('Select a valid area.', { fields: { locationId: 'Select a valid area.' } });
  if (data.nearbyCollegeId && !(await prisma.college.findUnique({ where: { id: data.nearbyCollegeId } })))
    throw badRequest('Select a valid college.', { fields: { nearbyCollegeId: 'Select a valid college.' } });
  const p = await prisma.property.create({
    data: { ...data, ownerId: me(req).id, status: env.moderationEnabled ? 'PENDING' : 'APPROVED' },
    include: propertyInclude,
  });
  res.status(201).json({ property: publicProperty(p, { isOwner: true }), moderation: env.moderationEnabled });
});

router.put('/:id', requireRole('OWNER'), writeLimiter, async (req, res) => {
  const id = param(req, 'id');
  const existing = await loadOwned(req, id);
  const data = body(req, propertySchema);
  if (!(await prisma.location.findUnique({ where: { id: data.locationId } })))
    throw badRequest('Select a valid area.', { fields: { locationId: 'Select a valid area.' } });
  // Edited listings go back to review so moderation can't be bypassed after approval.
  const status = env.moderationEnabled ? 'PENDING' : existing.status === 'REJECTED' ? 'APPROVED' : existing.status;
  const p = await prisma.property.update({
    where: { id },
    data: { ...data, status, moderationNote: env.moderationEnabled ? null : existing.moderationNote },
    include: propertyInclude,
  });
  res.json({ property: publicProperty(p, { isOwner: true }), moderation: env.moderationEnabled });
});

router.patch('/:id/availability', requireRole('OWNER'), async (req, res) => {
  const id = param(req, 'id');
  await loadOwned(req, id);
  const { availability } = body(req, z.object({ availability: z.enum(['AVAILABLE', 'UNAVAILABLE', 'RENTED']) }));
  const p = await prisma.property.update({ where: { id }, data: { availability }, include: propertyInclude });
  res.json({ property: publicProperty(p, { isOwner: true }) });
});

router.delete('/:id', requireRole('OWNER'), async (req, res) => {
  const id = param(req, 'id');
  const p = await loadOwned(req, id);
  await prisma.property.delete({ where: { id } });
  await Promise.all(p.images.map((i) => deleteStored(i.storageKey)));
  res.json({ ok: true });
});

router.post('/:id/images', requireRole('OWNER'), writeLimiter, imageUpload(10).array('images', 10), async (req, res) => {
  const id = param(req, 'id');
  const p = await loadOwned(req, id);
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw badRequest('Choose at least one image.');
  if (p.images.length + files.length > MAX_IMAGES) throw badRequest(`A listing can have at most ${MAX_IMAGES} photos.`);
  let order = p.images.reduce((m, i) => Math.max(m, i.sortOrder), -1);
  const saved = [];
  for (const file of files) {
    const s = await savePublicImage(file, `properties/${id}`);
    saved.push(
      await prisma.propertyImage.create({
        data: { propertyId: id, url: s.url, storageKey: s.key, sortOrder: ++order, altText: `${p.title} – photo ${order + 1}` },
      }),
    );
  }
  res.status(201).json({ images: saved.map((i) => ({ id: i.id, url: i.url, altText: i.altText })) });
});

router.delete('/:id/images/:imageId', requireRole('OWNER'), async (req, res) => {
  const id = param(req, 'id');
  const imageId = param(req, 'imageId');
  const p = await loadOwned(req, id);
  const img = p.images.find((i) => i.id === imageId);
  if (!img) throw notFound('Image not found.');
  await prisma.propertyImage.delete({ where: { id: imageId } });
  await deleteStored(img.storageKey);
  res.json({ ok: true });
});

router.put('/:id/images/order', requireRole('OWNER'), async (req, res) => {
  const id = param(req, 'id');
  const p = await loadOwned(req, id);
  const { ids } = body(req, z.object({ ids: z.array(idSchema).max(MAX_IMAGES) }));
  const own = new Set(p.images.map((i) => i.id));
  if (ids.some((i) => !own.has(i))) throw badRequest('Unknown image.');
  await prisma.$transaction(ids.map((imgId, idx) => prisma.propertyImage.update({ where: { id: imgId }, data: { sortOrder: idx } })));
  res.json({ ok: true });
});

// ── Enquiries ──

router.post('/:id/enquiries', requireRole('STUDENT'), writeLimiter, async (req, res) => {
  const id = param(req, 'id');
  const { message } = body(req, z.object({ message: z.string().trim().min(5, 'Write a short message to the owner.').max(1000) }));
  const student = me(req);
  const p = await prisma.property.findUnique({ where: { id }, include: { owner: { select: { id: true, status: true } } } });
  if (!p || p.status !== 'APPROVED' || p.owner.status !== 'ACTIVE') throw notFound('Listing not found.');
  await assertNotBlocked(student.id, p.ownerId);

  const conversation = await getOrCreateConversation(student.id, p.ownerId, 'ENQUIRY', p.id);
  const existing = await prisma.propertyEnquiry.findUnique({ where: { propertyId_studentId: { propertyId: id, studentId: student.id } } });
  const msg = await prisma.$transaction(async (tx) => {
    if (!existing) {
      await tx.propertyEnquiry.create({ data: { propertyId: id, studentId: student.id, conversationId: conversation.id, message } });
    }
    const m = await tx.message.create({ data: { conversationId: conversation.id, senderId: student.id, body: message } });
    await tx.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: m.createdAt } });
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId: conversation.id, userId: student.id } },
      data: { lastReadAt: m.createdAt },
    });
    return m;
  });
  emitToUser(p.ownerId, 'message', { conversationId: conversation.id, message: msg });
  if (!existing) {
    const name = (await prisma.studentProfile.findUnique({ where: { userId: student.id }, select: { displayName: true } }))?.displayName;
    await notify(p.ownerId, 'PROPERTY_ENQUIRY', `New enquiry for “${p.title}”`, `${name ?? 'A student'}: ${message.slice(0, 120)}`, `/messages/${conversation.id}`);
  }
  res.status(existing ? 200 : 201).json({ conversationId: conversation.id, firstEnquiry: !existing });
});

router.get('/:id/enquiries', requireRole('OWNER'), async (req, res) => {
  const id = param(req, 'id');
  await loadOwned(req, id);
  const rows = await prisma.propertyEnquiry.findMany({
    where: { propertyId: id },
    orderBy: { createdAt: 'desc' },
    include: { student: { select: { id: true, studentProfile: { select: { displayName: true, photoUrl: true, verificationStatus: true, college: { select: { name: true } } } } } } },
  });
  res.json({
    items: rows.map((e) => ({
      id: e.id,
      conversationId: e.conversationId,
      message: e.message,
      createdAt: e.createdAt,
      student: {
        id: e.student.id,
        displayName: e.student.studentProfile?.displayName ?? 'Student',
        photoUrl: e.student.studentProfile?.photoUrl ?? null,
        college: e.student.studentProfile?.college?.name ?? null,
        verified: e.student.studentProfile?.verificationStatus === 'VERIFIED',
      },
    })),
  });
});

export default router;
