import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, badRequest, conflict, forbidden, notFound, param, query } from '../lib/http';
import { requireRole, me } from '../middleware/auth';
import { idSchema } from '../lib/validators';
import { assertNotBlocked, getOrCreateConversation } from '../services/social';
import { notify } from '../services/notifications';
import { writeLimiter } from '../middleware/security';

const router = Router();
router.use(requireRole('STUDENT'));

const personSelect = {
  id: true,
  studentProfile: {
    select: {
      displayName: true,
      photoUrl: true,
      course: true,
      verificationStatus: true,
      college: { select: { name: true, shortName: true } },
      collegeOther: true,
      preferredLocation: { select: { name: true } },
    },
  },
} as const;

type Person = { id: string; studentProfile: { displayName: string; photoUrl: string | null; course: string | null; verificationStatus: string; college: { name: string; shortName: string | null } | null; collegeOther: string | null; preferredLocation: { name: string } | null } | null };
const person = (u: Person) => ({
  userId: u.id,
  displayName: u.studentProfile?.displayName ?? 'Student',
  photoUrl: u.studentProfile?.photoUrl ?? null,
  course: u.studentProfile?.course ?? null,
  college: u.studentProfile?.college?.shortName ?? u.studentProfile?.college?.name ?? u.studentProfile?.collegeOther ?? null,
  preferredLocation: u.studentProfile?.preferredLocation?.name ?? null,
  verified: u.studentProfile?.verificationStatus === 'VERIFIED',
});

router.get('/', async (req, res) => {
  const { status } = query(req, z.object({ status: z.enum(['incoming', 'outgoing', 'accepted']).optional() }));
  const uid = me(req).id;
  const [incoming, outgoing, accepted] = await Promise.all([
    !status || status === 'incoming'
      ? prisma.connectionRequest.findMany({ where: { receiverId: uid, status: 'PENDING' }, include: { sender: { select: personSelect } }, orderBy: { createdAt: 'desc' } })
      : [],
    !status || status === 'outgoing'
      ? prisma.connectionRequest.findMany({ where: { senderId: uid, status: 'PENDING' }, include: { receiver: { select: personSelect } }, orderBy: { createdAt: 'desc' } })
      : [],
    !status || status === 'accepted'
      ? prisma.connectionRequest.findMany({
          where: { status: 'ACCEPTED', OR: [{ senderId: uid }, { receiverId: uid }] },
          include: { sender: { select: personSelect }, receiver: { select: personSelect } },
          orderBy: { respondedAt: 'desc' },
        })
      : [],
  ]);
  res.json({
    incoming: incoming.map((r: any) => ({ id: r.id, message: r.message, createdAt: r.createdAt, person: person(r.sender) })),
    outgoing: outgoing.map((r: any) => ({ id: r.id, message: r.message, createdAt: r.createdAt, person: person(r.receiver) })),
    accepted: accepted.map((r: any) => ({ id: r.id, since: r.respondedAt, person: person(r.senderId === uid ? r.receiver : r.sender) })),
  });
});

router.post('/', writeLimiter, async (req, res) => {
  const { receiverId, message } = body(
    req,
    z.object({ receiverId: idSchema, message: z.string().trim().max(500).optional().transform((v) => v || null) }),
  );
  const uid = me(req).id;
  if (receiverId === uid) throw badRequest('You cannot connect with yourself.');
  const target = await prisma.user.findUnique({ where: { id: receiverId }, include: { studentProfile: true } });
  if (!target || target.role !== 'STUDENT' || target.status !== 'ACTIVE' || !target.studentProfile || target.studentProfile.visibility === 'HIDDEN')
    throw notFound('Student not found.');
  await assertNotBlocked(uid, receiverId);

  // If they already sent us a pending request, treat this as accepting it.
  const reverse = await prisma.connectionRequest.findUnique({ where: { senderId_receiverId: { senderId: receiverId, receiverId: uid } } });
  if (reverse?.status === 'ACCEPTED') throw conflict('You are already connected.');
  if (reverse?.status === 'PENDING') {
    const r = await prisma.connectionRequest.update({ where: { id: reverse.id }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
    await getOrCreateConversation(uid, receiverId, 'ROOMMATE');
    await notifyAccepted(uid, receiverId);
    return res.json({ request: r, autoAccepted: true });
  }

  const existing = await prisma.connectionRequest.findUnique({ where: { senderId_receiverId: { senderId: uid, receiverId } } });
  if (existing?.status === 'PENDING') throw conflict('You already sent a request to this student.');
  if (existing?.status === 'ACCEPTED') throw conflict('You are already connected.');

  const r = existing
    ? await prisma.connectionRequest.update({ where: { id: existing.id }, data: { status: 'PENDING', message, respondedAt: null, createdAt: new Date() } })
    : await prisma.connectionRequest.create({ data: { senderId: uid, receiverId, message } });

  const name = (await prisma.studentProfile.findUnique({ where: { userId: uid }, select: { displayName: true } }))?.displayName ?? 'A student';
  await notify(receiverId, 'CONNECTION_REQUEST', `${name} wants to connect`, message ?? 'Open your requests to accept or decline.', '/connections');
  res.status(201).json({ request: r });
});

async function notifyAccepted(accepterId: string, otherId: string) {
  const name = (await prisma.studentProfile.findUnique({ where: { userId: accepterId }, select: { displayName: true } }))?.displayName ?? 'A student';
  await notify(otherId, 'CONNECTION_ACCEPTED', `${name} accepted your connection request`, 'You can now message each other.', '/messages');
}

router.post('/:id/accept', async (req, res) => {
  const id = param(req, 'id');
  const uid = me(req).id;
  const r = await prisma.connectionRequest.findUnique({ where: { id } });
  if (!r || r.receiverId !== uid) throw notFound('Request not found.');
  if (r.status !== 'PENDING') throw conflict('This request is no longer pending.');
  await assertNotBlocked(uid, r.senderId);
  const updated = await prisma.connectionRequest.update({ where: { id }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
  const convo = await getOrCreateConversation(uid, r.senderId, 'ROOMMATE');
  await notifyAccepted(uid, r.senderId);
  res.json({ request: updated, conversationId: convo.id });
});

router.post('/:id/reject', async (req, res) => {
  const id = param(req, 'id');
  const r = await prisma.connectionRequest.findUnique({ where: { id } });
  if (!r || r.receiverId !== me(req).id) throw notFound('Request not found.');
  if (r.status !== 'PENDING') throw conflict('This request is no longer pending.');
  res.json({ request: await prisma.connectionRequest.update({ where: { id }, data: { status: 'REJECTED', respondedAt: new Date() } }) });
});

/** Withdraw an outgoing pending request. */
router.post('/:id/cancel', async (req, res) => {
  const id = param(req, 'id');
  const r = await prisma.connectionRequest.findUnique({ where: { id } });
  if (!r || r.senderId !== me(req).id) throw notFound('Request not found.');
  if (r.status !== 'PENDING') throw conflict('This request is no longer pending.');
  res.json({ request: await prisma.connectionRequest.update({ where: { id }, data: { status: 'CANCELLED' } }) });
});

/** Remove an accepted connection (either side). */
router.delete('/:id', async (req, res) => {
  const id = param(req, 'id');
  const uid = me(req).id;
  const r = await prisma.connectionRequest.findUnique({ where: { id } });
  if (!r || (r.senderId !== uid && r.receiverId !== uid)) throw notFound('Connection not found.');
  if (r.status !== 'ACCEPTED') throw forbidden('Only accepted connections can be removed.');
  res.json({ request: await prisma.connectionRequest.update({ where: { id }, data: { status: 'REMOVED' } }) });
});

export default router;
