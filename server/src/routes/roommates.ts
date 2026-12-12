import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { query } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { idSchema, dateSchema, boolish } from '../lib/validators';
import { computeCompatibility, loadWeights, DEFAULT_WEIGHTS } from '../services/matching';
import { publicStudent, studentInclude } from '../lib/serialize';
import { blockedIds } from '../services/social';
import { env } from '../config/env';

const router = Router();
const weights = loadWeights(env.MATCH_WEIGHTS);

const filters = z.object({
  collegeId: idSchema.optional(),
  locationId: idSchema.optional(),
  budgetMin: z.coerce.number().int().min(0).optional(),
  budgetMax: z.coerce.number().int().min(0).optional(),
  moveInFrom: dateSchema.optional(),
  moveInTo: dateSchema.optional(),
  accommodationType: z.enum(['FLAT', 'PG', 'HOSTEL', 'ANY']).optional(),
  roomSharing: z.enum(['PRIVATE_ROOM', 'SHARED_ROOM', 'ANY']).optional(),
  verifiedOnly: boolish.optional(),
  nonSmoker: boolish.optional(),
  food: z.enum(['VEGETARIAN', 'EGGETARIAN', 'NON_VEGETARIAN', 'VEGAN', 'JAIN']).optional(),
  sleepSchedule: z.enum(['EARLY_BIRD', 'NIGHT_OWL', 'FLEXIBLE']).optional(),
  minCleanliness: z.coerce.number().int().min(1).max(5).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(['best', 'newest', 'budget_asc']).default('best'),
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

router.get('/weights', (_req, res) => res.json({ weights, defaults: DEFAULT_WEIGHTS }));

router.get('/', requireRole('STUDENT'), async (req, res) => {
  const f = query(req, filters);
  const viewerId = me(req).id;
  const mine = await prisma.studentProfile.findUnique({ where: { userId: viewerId }, include: studentInclude });
  const excluded = [viewerId, ...(await blockedIds(viewerId))];

  const where: Prisma.StudentProfileWhereInput = {
    userId: { notIn: excluded },
    visibility: { in: ['PUBLIC', 'STUDENTS_ONLY'] },
    lookingForRoommate: true,
    user: { status: 'ACTIVE' },
  };
  const and: Prisma.StudentProfileWhereInput[] = [];
  if (f.collegeId) where.collegeId = f.collegeId;
  if (f.locationId) where.preferredLocationId = f.locationId;
  // Budget filter: candidate's range must overlap the requested range.
  if (f.budgetMax != null) and.push({ OR: [{ budgetMin: null }, { budgetMin: { lte: f.budgetMax } }], budgetMax: { not: null } });
  if (f.budgetMin != null) and.push({ budgetMax: { gte: f.budgetMin } });
  if (f.moveInFrom || f.moveInTo) where.moveInDate = { gte: f.moveInFrom, lte: f.moveInTo };
  if (f.accommodationType) where.accommodationType = { in: [f.accommodationType, 'ANY'] };
  if (f.roomSharing) where.roomSharing = { in: [f.roomSharing, 'ANY'] };
  if (f.verifiedOnly) where.verificationStatus = 'VERIFIED';
  const pref: Prisma.RoommatePreferenceWhereInput = {};
  if (f.nonSmoker) pref.smoking = 'NON_SMOKER';
  if (f.food) pref.food = f.food;
  if (f.sleepSchedule) pref.sleepSchedule = f.sleepSchedule;
  if (f.minCleanliness) pref.cleanliness = { gte: f.minCleanliness };
  if (Object.keys(pref).length) where.preference = pref;
  if (f.q) {
    const c = { contains: f.q, mode: 'insensitive' as const };
    and.push({ OR: [{ displayName: c }, { course: c }, { college: { name: c } }, { preferredLocation: { name: c } }] });
  }
  if (and.length) where.AND = and;

  // Scoring happens in the application layer; the candidate pool is bounded by the filters above.
  const candidates = await prisma.studentProfile.findMany({ where, include: studentInclude, take: 2000, orderBy: { createdAt: 'desc' } });
  const me_ = mine ? { ...mine, preferredCity: mine.preferredLocation?.city } : null;
  let scored = candidates.map((c) => ({
    profile: c,
    match: me_ ? computeCompatibility(me_, { ...c, preferredCity: c.preferredLocation?.city }, weights) : null,
  }));
  if (f.sort === 'best') scored.sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0));
  if (f.sort === 'budget_asc') scored.sort((a, b) => (a.profile.budgetMax ?? Infinity) - (b.profile.budgetMax ?? Infinity));

  const total = scored.length;
  scored = scored.slice((f.page - 1) * f.pageSize, f.page * f.pageSize);
  const ids = scored.map((s) => s.profile.userId);
  const [saved, conns] = await Promise.all([
    prisma.savedStudent.findMany({ where: { userId: viewerId, savedUserId: { in: ids } }, select: { savedUserId: true } }),
    prisma.connectionRequest.findMany({
      where: {
        status: { in: ['PENDING', 'ACCEPTED'] },
        OR: [
          { senderId: viewerId, receiverId: { in: ids } },
          { receiverId: viewerId, senderId: { in: ids } },
        ],
      },
    }),
  ]);
  const savedSet = new Set(saved.map((s) => s.savedUserId));

  res.json({
    items: scored.map(({ profile, match }) => {
      const conn = conns.find((c) => c.senderId === profile.userId || c.receiverId === profile.userId);
      return {
        ...publicStudent(profile),
        preference: undefined,
        compatibility: match ? { score: match.score, highlights: match.highlights.slice(0, 3), completeness: match.completeness } : null,
        saved: savedSet.has(profile.userId),
        connection: conn ? { id: conn.id, status: conn.status, direction: conn.senderId === viewerId ? 'outgoing' : 'incoming' } : null,
      };
    }),
    total,
    page: f.page,
    pageSize: f.pageSize,
    totalPages: Math.max(1, Math.ceil(total / f.pageSize)),
    viewerProfileCompleteness: mine ? null : 0,
  });
});

/** Home page: recently joined students who opted in to appear publicly (first name + college only). */
router.get('/recent-public', async (_req, res) => {
  const rows = await prisma.studentProfile.findMany({
    where: { visibility: 'PUBLIC', showOnHomePage: true, user: { status: 'ACTIVE' } },
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: { college: true, preferredLocation: true },
  });
  res.json({
    items: rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      photoUrl: r.photoUrl,
      college: r.college?.shortName ?? r.college?.name ?? r.collegeOther,
      preferredLocation: r.preferredLocation?.name ?? null,
      verified: r.verificationStatus === 'VERIFIED',
    })),
  });
});

export default router;
