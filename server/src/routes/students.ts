import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, badRequest, notFound, param } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { idSchema, dateSchema } from '../lib/validators';
import { imageUpload, savePublicImage, deleteStored } from '../services/storage';
import { loadMe } from './auth';
import { publicStudent, studentInclude } from '../lib/serialize';
import { computeCompatibility, loadWeights } from '../services/matching';
import { isBlockedEitherWay } from '../services/social';
import { env } from '../config/env';
import { writeLimiter } from '../middleware/security';

const router = Router();
const weights = loadWeights(env.MATCH_WEIGHTS);

const nullableStr = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v === undefined ? undefined : v || null));
const scale = z.coerce.number().int().min(1).max(5).nullable().optional();

const profileSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Enter a display name.').max(40),
    collegeId: idSchema.nullable().optional(),
    collegeOther: nullableStr(120),
    course: nullableStr(100),
    yearOfStudy: z.coerce.number().int().min(1).max(7).nullable().optional(),
    gender: z.enum(['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']).nullable().optional(),
    showGender: z.boolean().optional(),
    currentLocation: nullableStr(120),
    preferredLocationId: idSchema.nullable().optional(),
    bio: nullableStr(600),
    budgetMin: z.coerce.number().int().min(0).max(200000).nullable().optional(),
    budgetMax: z.coerce.number().int().min(500).max(200000).nullable().optional(),
    moveInDate: dateSchema.nullable().optional(),
    accommodationType: z.enum(['FLAT', 'PG', 'HOSTEL', 'ANY']).nullable().optional(),
    roomSharing: z.enum(['PRIVATE_ROOM', 'SHARED_ROOM', 'ANY']).nullable().optional(),
    lookingForRoommate: z.boolean().optional(),
    visibility: z.enum(['PUBLIC', 'STUDENTS_ONLY', 'HIDDEN']).optional(),
    showOnHomePage: z.boolean().optional(),
    preference: z
      .object({
        cleanliness: scale,
        noiseTolerance: scale,
        sleepSchedule: z.enum(['EARLY_BIRD', 'NIGHT_OWL', 'FLEXIBLE']).nullable().optional(),
        studyHabit: z.enum(['QUIET_AT_HOME', 'GROUP_STUDY', 'STUDY_OUTSIDE', 'FLEXIBLE']).nullable().optional(),
        smoking: z.enum(['NON_SMOKER', 'OCCASIONAL', 'SMOKER']).nullable().optional(),
        okWithSmoker: z.boolean().nullable().optional(),
        food: z.enum(['VEGETARIAN', 'EGGETARIAN', 'NON_VEGETARIAN', 'VEGAN', 'JAIN']).nullable().optional(),
        okWithNonVeg: z.boolean().nullable().optional(),
        socialStyle: z.enum(['INTROVERT', 'AMBIVERT', 'EXTROVERT']).nullable().optional(),
        pets: z.enum(['NO_PETS', 'OK_WITH_PETS', 'HAVE_PETS']).nullable().optional(),
        guests: z.enum(['RARELY', 'SOMETIMES', 'OFTEN']).nullable().optional(),
        drinkingOk: z.boolean().nullable().optional(),
        otherNotes: nullableStr(300),
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.budgetMin != null && v.budgetMax != null && v.budgetMin > v.budgetMax)
      ctx.addIssue({ code: 'custom', path: ['budgetMax'], message: 'Maximum budget must be at least the minimum.' });
  });

router.put('/me', requireRole('STUDENT'), writeLimiter, async (req, res) => {
  const data = body(req, profileSchema);
  const user = me(req);
  const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id } });
  if (!profile) throw notFound('Student profile not found.');

  if (data.collegeId && !(await prisma.college.findUnique({ where: { id: data.collegeId } })))
    throw badRequest('Select a valid college.', { fields: { collegeId: 'Select a valid college.' } });
  if (data.preferredLocationId && !(await prisma.location.findUnique({ where: { id: data.preferredLocationId } })))
    throw badRequest('Select a valid area.', { fields: { preferredLocationId: 'Select a valid area.' } });

  const { preference, ...fields } = data;
  await prisma.studentProfile.update({
    where: { id: profile.id },
    data: {
      ...fields,
      collegeOther: fields.collegeId ? null : fields.collegeOther,
      preference: preference ? { upsert: { create: preference, update: preference } } : undefined,
    },
  });
  res.json({ user: await loadMe(user.id) });
});

router.post('/me/photo', requireRole('STUDENT'), writeLimiter, imageUpload(1).single('photo'), async (req, res) => {
  if (!req.file) throw badRequest('Choose a photo to upload.');
  const user = me(req);
  const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: user.id } });
  const saved = await savePublicImage(req.file, 'profiles');
  await prisma.studentProfile.update({ where: { id: profile.id }, data: { photoUrl: saved.url, photoKey: saved.key } });
  await deleteStored(profile.photoKey);
  res.json({ user: await loadMe(user.id) });
});

router.delete('/me/photo', requireRole('STUDENT'), async (req, res) => {
  const user = me(req);
  const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: user.id } });
  await prisma.studentProfile.update({ where: { id: profile.id }, data: { photoUrl: null, photoKey: null } });
  await deleteStored(profile.photoKey);
  res.json({ user: await loadMe(user.id) });
});

/** Public (to signed-in students) view of one student's profile, with a compatibility breakdown. */
router.get('/:userId', requireRole('STUDENT', 'ADMIN'), async (req, res) => {
  const viewer = me(req);
  const userId = param(req, 'userId');
  const target = await prisma.studentProfile.findUnique({
    where: { userId },
    include: { ...studentInclude, user: { select: { status: true } } },
  });
  const isSelf = userId === viewer.id;
  if (!target || target.user.status !== 'ACTIVE') throw notFound('Profile not found.');
  if (!isSelf && viewer.role !== 'ADMIN') {
    if (target.visibility === 'HIDDEN') throw notFound('Profile not found.');
    if (await isBlockedEitherWay(viewer.id, userId)) throw notFound('Profile not found.');
  }

  let compatibility = null;
  let relationship = null;
  if (!isSelf && viewer.role === 'STUDENT') {
    const mine = await prisma.studentProfile.findUnique({ where: { userId: viewer.id }, include: studentInclude });
    if (mine) {
      compatibility = computeCompatibility(
        { ...mine, preferredCity: mine.preferredLocation?.city },
        { ...target, preferredCity: target.preferredLocation?.city },
        weights,
      );
    }
    const [conn, saved, blocked] = await Promise.all([
      prisma.connectionRequest.findFirst({
        where: { OR: [{ senderId: viewer.id, receiverId: userId }, { senderId: userId, receiverId: viewer.id }], NOT: { status: { in: ['CANCELLED', 'REMOVED'] } } },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.savedStudent.findUnique({ where: { userId_savedUserId: { userId: viewer.id, savedUserId: userId } } }),
      prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: viewer.id, blockedId: userId } } }),
    ]);
    relationship = {
      connection: conn ? { id: conn.id, status: conn.status, direction: conn.senderId === viewer.id ? 'outgoing' : 'incoming' } : null,
      saved: Boolean(saved),
      blockedByMe: Boolean(blocked),
    };
  }
  res.json({ profile: publicStudent(target), compatibility, relationship, isSelf });
});

export default router;
