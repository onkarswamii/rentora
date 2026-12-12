import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, badRequest, conflict } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { emailSchema } from '../lib/validators';
import { docUpload, savePrivateDocument } from '../services/storage';
import { sensitiveLimiter } from '../middleware/security';

const router = Router();
router.use(requireRole('STUDENT'));

const FREE_MAIL = /@(gmail|yahoo|outlook|hotmail|live|icloud|rediffmail|proton|protonmail|aol|zoho|yandex)\./i;

router.get('/me', async (req, res) => {
  const uid = me(req).id;
  const [profile, history] = await Promise.all([
    prisma.studentProfile.findUnique({ where: { userId: uid }, select: { verificationStatus: true } }),
    prisma.verificationRequest.findMany({
      where: { userId: uid },
      orderBy: { createdAt: 'desc' },
      select: { id: true, method: true, collegeEmail: true, status: true, reviewNote: true, reviewedAt: true, createdAt: true, documentKey: true },
    }),
  ]);
  res.json({
    status: profile?.verificationStatus ?? 'NOT_SUBMITTED',
    // Students see that a document was attached, never its storage location.
    history: history.map(({ documentKey, ...h }) => ({ ...h, hasDocument: Boolean(documentKey) })),
  });
});

const submitSchema = z
  .object({
    method: z.enum(['COLLEGE_EMAIL', 'STUDENT_ID']),
    collegeEmail: emailSchema.optional().or(z.literal('').transform(() => undefined)),
    studentIdNumber: z.string().trim().max(40).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.method === 'COLLEGE_EMAIL') {
      if (!v.collegeEmail) ctx.addIssue({ code: 'custom', path: ['collegeEmail'], message: 'Enter your college-issued email address.' });
      else if (FREE_MAIL.test(v.collegeEmail))
        ctx.addIssue({ code: 'custom', path: ['collegeEmail'], message: 'Use the email address issued by your college, not a personal one.' });
    }
  });

router.post('/', sensitiveLimiter, docUpload.single('document'), async (req, res) => {
  const data = body(req, submitSchema);
  const uid = me(req).id;
  const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: uid } });
  if (profile.verificationStatus === 'VERIFIED') throw conflict('Your account is already verified.');
  if (profile.verificationStatus === 'PENDING') throw conflict('You already have a verification request under review.');
  if (data.method === 'STUDENT_ID' && !req.file)
    throw badRequest('Upload a photo or PDF of your student ID.', { fields: { document: 'Upload a photo or PDF of your student ID.' } });

  const doc = req.file ? await savePrivateDocument(req.file) : null;
  const request = await prisma.$transaction(async (tx) => {
    const r = await tx.verificationRequest.create({
      data: {
        userId: uid,
        method: data.method,
        collegeEmail: data.collegeEmail ?? null,
        studentIdNumber: data.studentIdNumber || null,
        notes: data.notes || null,
        documentKey: doc?.key ?? null,
        documentMime: doc?.mime ?? null,
      },
    });
    await tx.studentProfile.update({ where: { id: profile.id }, data: { verificationStatus: 'PENDING' } });
    return r;
  });
  res.status(201).json({ id: request.id, status: 'PENDING' });
});

export default router;
