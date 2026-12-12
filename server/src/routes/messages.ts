import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { body, forbidden, notFound, param, query, badRequest } from '../lib/http';
import { requireAuth, me } from '../middleware/auth';
import { idSchema } from '../lib/validators';
import { areConnected, getOrCreateConversation, isBlockedEitherWay } from '../services/social';
import { emitToUser } from '../services/realtime';
import { notify } from '../services/notifications';
import { writeLimiter } from '../middleware/security';

const router = Router();
router.use(requireAuth);

const otherSelect = {
  id: true,
  role: true,
  status: true,
  fullName: true,
  studentProfile: { select: { displayName: true, photoUrl: true, verificationStatus: true } },
  ownerProfile: { select: { displayName: true, photoUrl: true, verificationStatus: true } },
} as const;

function describe(u: any) {
  const p = u.role === 'STUDENT' ? u.studentProfile : u.ownerProfile;
  return {
    id: u.id,
    role: u.role,
    displayName: p?.displayName ?? u.fullName.split(' ')[0],
    photoUrl: p?.photoUrl ?? null,
    verified: p?.verificationStatus === 'VERIFIED',
    active: u.status === 'ACTIVE',
  };
}

async function loadParticipation(conversationId: string, userId: string) {
  const part = await prisma.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId } } });
  if (!part) throw notFound('Conversation not found.'); // never reveal others' conversations
  return part;
}

router.get('/conversations', async (req, res) => {
  const uid = me(req).id;
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId: uid },
    include: {
      conversation: {
        include: {
          property: { select: { id: true, title: true } },
          participants: { where: { userId: { not: uid } }, include: { user: { select: otherSelect } } },
          messages: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      },
    },
    orderBy: { conversation: { lastMessageAt: 'desc' } },
  });
  const blocked = new Set(
    (await prisma.block.findMany({ where: { blockerId: uid }, select: { blockedId: true } })).map((b) => b.blockedId),
  );
  const items = await Promise.all(
    parts.map(async (p) => {
      const c = p.conversation;
      const other = c.participants[0]?.user;
      const unread = await prisma.message.count({ where: { conversationId: c.id, senderId: { not: uid }, readAt: null } });
      return {
        id: c.id,
        type: c.type,
        property: c.property,
        other: other ? { ...describe(other), blockedByMe: blocked.has(other.id) } : null,
        lastMessage: c.messages[0] ? { body: c.messages[0].body, createdAt: c.messages[0].createdAt, mine: c.messages[0].senderId === uid } : null,
        lastMessageAt: c.lastMessageAt,
        unread,
      };
    }),
  );
  res.json({ items: items.filter((i) => i.lastMessage || i.type === 'ROOMMATE') });
});

router.get('/unread-count', async (req, res) => {
  const uid = me(req).id;
  const count = await prisma.message.count({
    where: { senderId: { not: uid }, readAt: null, conversation: { participants: { some: { userId: uid } } } },
  });
  res.json({ count });
});

/** Start (or reopen) a direct conversation with a connected student. */
router.post('/conversations', writeLimiter, async (req, res) => {
  const { userId } = body(req, z.object({ userId: idSchema }));
  const uid = me(req).id;
  if (userId === uid) throw badRequest('You cannot message yourself.');
  if (await isBlockedEitherWay(uid, userId)) throw forbidden('You cannot message this account.');
  if (me(req).role !== 'STUDENT' || !(await areConnected(uid, userId)))
    throw forbidden('You can message a student after they accept your connection request.');
  const c = await getOrCreateConversation(uid, userId, 'ROOMMATE');
  res.json({ conversationId: c.id });
});

router.get('/conversations/:id', async (req, res) => {
  const id = param(req, 'id');
  const uid = me(req).id;
  await loadParticipation(id, uid);
  const { before } = query(req, z.object({ before: z.coerce.date().optional() }));
  const c = await prisma.conversation.findUniqueOrThrow({
    where: { id },
    include: {
      property: { select: { id: true, title: true, rent: true, images: { take: 1, orderBy: { sortOrder: 'asc' } } } },
      participants: { where: { userId: { not: uid } }, include: { user: { select: otherSelect } } },
    },
  });
  const messages = await prisma.message.findMany({
    where: { conversationId: id, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const other = c.participants[0]?.user;
  const [blockedByMe, blockedEither] = other
    ? await Promise.all([
        prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: uid, blockedId: other.id } } }),
        isBlockedEitherWay(uid, other.id),
      ])
    : [null, false];
  let canSend = Boolean(other && other.status === 'ACTIVE' && !blockedEither);
  if (canSend && c.type === 'ROOMMATE' && other) canSend = await areConnected(uid, other.id);
  res.json({
    conversation: {
      id: c.id,
      type: c.type,
      property: c.property ? { id: c.property.id, title: c.property.title, rent: c.property.rent, image: c.property.images[0]?.url ?? null } : null,
      other: other ? { ...describe(other), blockedByMe: Boolean(blockedByMe) } : null,
      canSend,
    },
    messages: messages.reverse().map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, readAt: m.readAt, mine: m.senderId === uid, senderId: m.senderId })),
    hasMore: messages.length === 50,
  });
});

router.post('/conversations/:id/messages', writeLimiter, async (req, res) => {
  const id = param(req, 'id');
  const uid = me(req).id;
  await loadParticipation(id, uid);
  const { body: text } = body(req, z.object({ body: z.string().trim().min(1, 'Message cannot be empty.').max(2000) }));
  const c = await prisma.conversation.findUniqueOrThrow({ where: { id }, include: { participants: true } });
  const otherId = c.participants.find((p) => p.userId !== uid)?.userId;
  if (!otherId) throw notFound('Conversation not found.');
  const other = await prisma.user.findUniqueOrThrow({ where: { id: otherId }, select: { status: true } });
  if (other.status !== 'ACTIVE') throw forbidden('This account is no longer active.');
  if (await isBlockedEitherWay(uid, otherId)) throw forbidden('You cannot message this account.');
  if (c.type === 'ROOMMATE' && !(await areConnected(uid, otherId))) throw forbidden('You are no longer connected with this student.');

  const msg = await prisma.$transaction(async (tx) => {
    const m = await tx.message.create({ data: { conversationId: id, senderId: uid, body: text } });
    await tx.conversation.update({ where: { id }, data: { lastMessageAt: m.createdAt } });
    await tx.conversationParticipant.update({ where: { conversationId_userId: { conversationId: id, userId: uid } }, data: { lastReadAt: m.createdAt } });
    return m;
  });

  const payload = { conversationId: id, message: { id: msg.id, body: msg.body, createdAt: msg.createdAt, readAt: null, senderId: uid } };
  emitToUser(otherId, 'message', payload);
  emitToUser(uid, 'message', payload); // other tabs of the sender

  // One "new message" notification per unread burst, to avoid flooding the bell.
  const unreadFromMe = await prisma.message.count({ where: { conversationId: id, senderId: uid, readAt: null } });
  if (unreadFromMe === 1) {
    const sender = await prisma.user.findUniqueOrThrow({ where: { id: uid }, select: otherSelect });
    await notify(otherId, 'NEW_MESSAGE', `New message from ${describe(sender).displayName}`, text.slice(0, 120), `/messages/${id}`);
  }
  res.status(201).json({ message: { ...payload.message, mine: true } });
});

router.post('/conversations/:id/read', async (req, res) => {
  const id = param(req, 'id');
  const uid = me(req).id;
  await loadParticipation(id, uid);
  const now = new Date();
  const { count } = await prisma.message.updateMany({ where: { conversationId: id, senderId: { not: uid }, readAt: null }, data: { readAt: now } });
  await prisma.conversationParticipant.update({ where: { conversationId_userId: { conversationId: id, userId: uid } }, data: { lastReadAt: now } });
  if (count) {
    const c = await prisma.conversation.findUniqueOrThrow({ where: { id }, include: { participants: true } });
    const otherId = c.participants.find((p) => p.userId !== uid)?.userId;
    if (otherId) emitToUser(otherId, 'read', { conversationId: id, readAt: now });
  }
  res.json({ ok: true, marked: count });
});

export default router;
