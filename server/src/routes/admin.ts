import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { body, badRequest, conflict, forbidden, notFound, param, query } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { publicProperty, propertyInclude } from '../lib/serialize';
import { notify } from '../services/notifications';
import { resolvePrivateDocument } from '../services/storage';

const router = Router();
// Every admin route is protected server-side.
router.use(requireRole('ADMIN'));

const reason = z.string().trim().min(3, 'Give a short reason.').max(500);
const optionalReason = z.string().trim().max(500).optional().transform((v) => v || null);
const page = z.coerce.number().int().min(1).default(1);

async function audit(adminId: string, action: string, targetType: string, targetId: string, why?: string | null, metadata?: Prisma.InputJsonValue) {
  await prisma.adminAction.create({ data: { adminId, action, targetType, targetId, reason: why ?? null, metadata } });
}

router.get('/stats', async (_req, res) => {
  const [students, owners, listings, pendingListings, approvedListings, verifiedStudents, pendingVerifications, openUserReports, openPropertyReports, unresolvedContact, recent] =
    await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT', status: { not: 'DEACTIVATED' } } }),
      prisma.user.count({ where: { role: 'OWNER', status: { not: 'DEACTIVATED' } } }),
      prisma.property.count({ where: { status: { not: 'REMOVED' } } }),
      prisma.property.count({ where: { status: 'PENDING' } }),
      prisma.property.count({ where: { status: 'APPROVED' } }),
      prisma.studentProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.verificationRequest.count({ where: { status: 'PENDING' } }),
      prisma.userReport.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      prisma.propertyReport.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      prisma.contactMessage.count({ where: { resolved: false } }),
      prisma.user.findMany({
        where: { role: { not: 'ADMIN' } },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, fullName: true, email: true, role: true, status: true, createdAt: true },
      }),
    ]);
  const actions = await prisma.adminAction.findMany({ orderBy: { createdAt: 'desc' }, take: 10, include: { admin: { select: { fullName: true } } } });
  res.json({
    stats: { students, owners, listings, pendingListings, approvedListings, verifiedStudents, pendingVerifications, openReports: openUserReports + openPropertyReports, unresolvedContact },
    recentRegistrations: recent,
    recentActions: actions.map((a) => ({ id: a.id, action: a.action, targetType: a.targetType, targetId: a.targetId, reason: a.reason, admin: a.admin.fullName, createdAt: a.createdAt })),
  });
});

// ── Users ──

router.get('/users', async (req, res) => {
  const f = query(
    req,
    z.object({ q: z.string().trim().max(100).optional(), role: z.enum(['STUDENT', 'OWNER', 'ADMIN']).optional(), status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional(), page }),
  );
  const where: Prisma.UserWhereInput = {
    ...(f.role ? { role: f.role } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.q ? { OR: [{ fullName: { contains: f.q, mode: 'insensitive' } }, { email: { contains: f.q, mode: 'insensitive' } }, { phone: { contains: f.q } }] } : {}),
  };
  const size = 20;
  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (f.page - 1) * size,
      take: size,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        lastLoginAt: true,
        studentProfile: { select: { verificationStatus: true, college: { select: { shortName: true, name: true } }, collegeOther: true } },
        ownerProfile: { select: { verificationStatus: true, ownerType: true } },
        _count: { select: { properties: true, reportsAgainst: true } },
      },
    }),
  ]);
  res.json({ items, total, page: f.page, totalPages: Math.max(1, Math.ceil(total / size)) });
});

router.get('/users/:id', async (req, res) => {
  const id = param(req, 'id');
  const u = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      statusReason: true,
      emailVerifiedAt: true,
      createdAt: true,
      lastLoginAt: true,
      studentProfile: { include: { college: true, preferredLocation: true } },
      ownerProfile: true,
      properties: { select: { id: true, title: true, status: true, availability: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
      reportsAgainst: { select: { id: true, reason: true, details: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });
  if (!u) throw notFound('User not found.');
  const actions = await prisma.adminAction.findMany({ where: { targetType: 'USER', targetId: id }, orderBy: { createdAt: 'desc' }, include: { admin: { select: { fullName: true } } } });
  res.json({ user: { ...u, studentProfile: u.studentProfile ? { ...u.studentProfile, photoKey: undefined } : null }, actions });
});

router.post('/users/:id/suspend', async (req, res) => {
  const id = param(req, 'id');
  const { reason: why } = body(req, z.object({ reason }));
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) throw notFound('User not found.');
  if (u.role === 'ADMIN') throw forbidden('Administrators cannot be suspended here.');
  if (u.status !== 'ACTIVE') throw conflict('This account is not active.');
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { status: 'SUSPENDED', statusReason: why } }),
    prisma.session.deleteMany({ where: { userId: id } }), // immediate sign-out
  ]);
  await audit(me(req).id, 'USER_SUSPENDED', 'USER', id, why);
  res.json({ ok: true });
});

router.post('/users/:id/reactivate', async (req, res) => {
  const id = param(req, 'id');
  const { reason: why } = body(req, z.object({ reason: optionalReason }));
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) throw notFound('User not found.');
  if (u.status !== 'SUSPENDED') throw conflict('Only suspended accounts can be reactivated.');
  await prisma.user.update({ where: { id }, data: { status: 'ACTIVE', statusReason: null } });
  await audit(me(req).id, 'USER_REACTIVATED', 'USER', id, why);
  await notify(id, 'ACCOUNT_UPDATE', 'Your account has been reactivated', why ?? undefined);
  res.json({ ok: true });
});

router.post('/owners/:id/verification', async (req, res) => {
  const id = param(req, 'id');
  const { verified, reason: why } = body(req, z.object({ verified: z.boolean(), reason: optionalReason }));
  const p = await prisma.ownerProfile.findUnique({ where: { userId: id } });
  if (!p) throw notFound('Owner not found.');
  await prisma.ownerProfile.update({ where: { id: p.id }, data: { verificationStatus: verified ? 'VERIFIED' : 'NOT_SUBMITTED' } });
  await audit(me(req).id, verified ? 'OWNER_VERIFIED' : 'OWNER_UNVERIFIED', 'USER', id, why);
  await notify(id, 'ACCOUNT_UPDATE', verified ? 'Your owner profile is now verified' : 'Your owner verification was removed', why ?? undefined);
  res.json({ ok: true });
});

// ── Property moderation ──

router.get('/properties', async (req, res) => {
  const f = query(req, z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REMOVED']).optional(), q: z.string().trim().max(100).optional(), page }));
  const where: Prisma.PropertyWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.q ? { OR: [{ title: { contains: f.q, mode: 'insensitive' } }, { owner: { email: { contains: f.q, mode: 'insensitive' } } }] } : {}),
  };
  const size = 20;
  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip: (f.page - 1) * size,
      take: size,
      include: { ...propertyInclude, _count: { select: { reports: true, enquiries: true, savedBy: true } } },
    }),
  ]);
  res.json({
    items: rows.map((r) => ({ ...publicProperty(r, { isAdmin: true }), ownerEmail: r.owner.email, reportCount: r._count.reports })),
    total,
    page: f.page,
    totalPages: Math.max(1, Math.ceil(total / size)),
  });
});

async function moderate(req: any, res: any, status: 'APPROVED' | 'REJECTED' | 'REMOVED', requireReason: boolean) {
  const id = param(req, 'id');
  const { reason: why } = body(req, z.object({ reason: requireReason ? reason : optionalReason }));
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw notFound('Listing not found.');
  if (p.status === status) throw conflict(`Listing is already ${status.toLowerCase()}.`);
  await prisma.property.update({ where: { id }, data: { status, moderationNote: why, moderatedAt: new Date() } });
  await audit(me(req).id, `LISTING_${status}`, 'PROPERTY', id, why);
  const type = status === 'APPROVED' ? 'LISTING_APPROVED' : status === 'REJECTED' ? 'LISTING_REJECTED' : 'LISTING_REMOVED';
  const title =
    status === 'APPROVED' ? `Your listing “${p.title}” is live` : status === 'REJECTED' ? `Your listing “${p.title}” needs changes` : `Your listing “${p.title}” was removed`;
  await notify(p.ownerId, type, title, why ?? undefined, `/owner/properties/${id}/edit`);
  res.json({ ok: true });
}

router.post('/properties/:id/approve', (req, res) => moderate(req, res, 'APPROVED', false));
router.post('/properties/:id/reject', (req, res) => moderate(req, res, 'REJECTED', true));
router.post('/properties/:id/remove', (req, res) => moderate(req, res, 'REMOVED', true));

// ── Verification review ──

router.get('/verifications', async (req, res) => {
  const f = query(req, z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'), page }));
  const size = 20;
  const where = { status: f.status };
  const [total, rows] = await Promise.all([
    prisma.verificationRequest.count({ where }),
    prisma.verificationRequest.findMany({
      where,
      orderBy: { createdAt: f.status === 'PENDING' ? 'asc' : 'desc' },
      skip: (f.page - 1) * size,
      take: size,
      include: {
        user: { select: { id: true, fullName: true, email: true, studentProfile: { select: { course: true, yearOfStudy: true, college: { select: { name: true } }, collegeOther: true } } } },
        reviewer: { select: { fullName: true } },
      },
    }),
  ]);
  res.json({
    items: rows.map(({ documentKey, ...r }) => ({ ...r, hasDocument: Boolean(documentKey) })),
    total,
    page: f.page,
    totalPages: Math.max(1, Math.ceil(total / size)),
  });
});

/** Streams a private verification document to an authorised admin only. Not cacheable. */
router.get('/verifications/:id/document', async (req, res) => {
  const id = param(req, 'id');
  const r = await prisma.verificationRequest.findUnique({ where: { id } });
  if (!r?.documentKey) throw notFound('No document attached.');
  await audit(me(req).id, 'VERIFICATION_DOCUMENT_VIEWED', 'VERIFICATION', id);
  const doc = resolvePrivateDocument(r.documentKey);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (doc.signedUrl) return res.json({ url: doc.signedUrl });
  res.type(r.documentMime ?? 'application/octet-stream');
  res.sendFile(doc.filePath!);
});

router.post('/verifications/:id/:decision', async (req, res) => {
  const id = param(req, 'id');
  const decision = req.params.decision;
  if (decision !== 'approve' && decision !== 'reject') throw notFound();
  const { reason: why } = body(req, z.object({ reason: decision === 'reject' ? reason : optionalReason }));
  const r = await prisma.verificationRequest.findUnique({ where: { id } });
  if (!r) throw notFound('Request not found.');
  if (r.status !== 'PENDING') throw conflict('This request has already been reviewed.');
  const approved = decision === 'approve';
  await prisma.$transaction([
    prisma.verificationRequest.update({
      where: { id },
      data: { status: approved ? 'APPROVED' : 'REJECTED', reviewerId: me(req).id, reviewNote: why, reviewedAt: new Date() },
    }),
    prisma.studentProfile.update({ where: { userId: r.userId }, data: { verificationStatus: approved ? 'VERIFIED' : 'REJECTED' } }),
  ]);
  await audit(me(req).id, approved ? 'VERIFICATION_APPROVED' : 'VERIFICATION_REJECTED', 'VERIFICATION', id, why, { userId: r.userId });
  await notify(
    r.userId,
    approved ? 'VERIFICATION_APPROVED' : 'VERIFICATION_REJECTED',
    approved ? 'You are now a verified student' : 'Your verification request was not approved',
    approved ? 'A verified badge now appears on your profile.' : `${why ?? ''} You can submit a new request.`.trim(),
    '/verification',
  );
  res.json({ ok: true });
});

// ── Reports ──

router.get('/reports', async (req, res) => {
  const f = query(req, z.object({ type: z.enum(['user', 'property']).default('user'), status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED']).optional(), page }));
  const size = 20;
  const statusWhere = f.status ? { status: f.status } : {};
  if (f.type === 'user') {
    const [total, rows] = await Promise.all([
      prisma.userReport.count({ where: statusWhere }),
      prisma.userReport.findMany({
        where: statusWhere,
        orderBy: { createdAt: 'desc' },
        skip: (f.page - 1) * size,
        take: size,
        include: {
          reporter: { select: { id: true, fullName: true, email: true } },
          reportedUser: { select: { id: true, fullName: true, email: true, role: true, status: true } },
          message: { select: { body: true, createdAt: true } },
          handledBy: { select: { fullName: true } },
        },
      }),
    ]);
    return res.json({ items: rows, total, page: f.page, totalPages: Math.max(1, Math.ceil(total / size)) });
  }
  const [total, rows] = await Promise.all([
    prisma.propertyReport.count({ where: statusWhere }),
    prisma.propertyReport.findMany({
      where: statusWhere,
      orderBy: { createdAt: 'desc' },
      skip: (f.page - 1) * size,
      take: size,
      include: {
        reporter: { select: { id: true, fullName: true, email: true } },
        property: { select: { id: true, title: true, status: true, ownerId: true } },
        handledBy: { select: { fullName: true } },
      },
    }),
  ]);
  res.json({ items: rows, total, page: f.page, totalPages: Math.max(1, Math.ceil(total / size)) });
});

router.patch('/reports/:type/:id', async (req, res) => {
  const id = param(req, 'id');
  const type = req.params.type;
  if (type !== 'user' && type !== 'property') throw notFound();
  const data = body(req, z.object({ status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED']), resolutionNote: optionalReason }));
  if ((data.status === 'RESOLVED' || data.status === 'DISMISSED') && !data.resolutionNote)
    throw badRequest('Add a note explaining the outcome.', { fields: { resolutionNote: 'Add a note explaining the outcome.' } });
  const update = { status: data.status, resolutionNote: data.resolutionNote, handledById: me(req).id };
  if (type === 'user') {
    const r = await prisma.userReport.findUnique({ where: { id } });
    if (!r) throw notFound('Report not found.');
    await prisma.userReport.update({ where: { id }, data: update });
  } else {
    const r = await prisma.propertyReport.findUnique({ where: { id } });
    if (!r) throw notFound('Report not found.');
    await prisma.propertyReport.update({ where: { id }, data: update });
  }
  await audit(me(req).id, `REPORT_${data.status}`, type === 'user' ? 'USER_REPORT' : 'PROPERTY_REPORT', id, data.resolutionNote);
  res.json({ ok: true });
});

// ── Contact messages ──

router.get('/contact', async (req, res) => {
  const f = query(req, z.object({ resolved: z.enum(['true', 'false']).optional(), page }));
  const where = f.resolved ? { resolved: f.resolved === 'true' } : {};
  const size = 20;
  const [total, items] = await Promise.all([
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * size, take: size }),
  ]);
  res.json({ items, total, page: f.page, totalPages: Math.max(1, Math.ceil(total / size)) });
});

router.patch('/contact/:id', async (req, res) => {
  const id = param(req, 'id');
  const { resolved } = body(req, z.object({ resolved: z.boolean() }));
  const { count } = await prisma.contactMessage.updateMany({ where: { id }, data: { resolved } });
  if (!count) throw notFound('Message not found.');
  res.json({ ok: true });
});

router.get('/actions', async (req, res) => {
  const f = query(req, z.object({ page }));
  const size = 30;
  const [total, rows] = await Promise.all([
    prisma.adminAction.count(),
    prisma.adminAction.findMany({ orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * size, take: size, include: { admin: { select: { fullName: true } } } }),
  ]);
  res.json({ items: rows, total, page: f.page, totalPages: Math.max(1, Math.ceil(total / size)) });
});

export default router;
