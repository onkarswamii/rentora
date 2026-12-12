import { prisma } from '../lib/prisma';
import { forbidden } from '../lib/http';

/** True when either user has blocked the other. */
export async function isBlockedEitherWay(a: string, b: string) {
  const block = await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return Boolean(block);
}

export async function assertNotBlocked(a: string, b: string) {
  if (await isBlockedEitherWay(a, b)) throw forbidden('You cannot interact with this account.');
}

/** IDs of users the given user has blocked or been blocked by. */
export async function blockedIds(userId: string): Promise<string[]> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

export async function areConnected(a: string, b: string) {
  const c = await prisma.connectionRequest.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [
        { senderId: a, receiverId: b },
        { senderId: b, receiverId: a },
      ],
    },
    select: { id: true },
  });
  return Boolean(c);
}

export const conversationKey = (a: string, b: string, propertyId?: string | null) => {
  const [x, y] = [a, b].sort();
  return `${x}:${y}:${propertyId ?? 'direct'}`;
};

/** Find or create a conversation between two users (optionally about a property). Idempotent. */
export async function getOrCreateConversation(a: string, b: string, type: 'ROOMMATE' | 'ENQUIRY', propertyId?: string | null) {
  const key = conversationKey(a, b, propertyId);
  const existing = await prisma.conversation.findUnique({ where: { key } });
  if (existing) return existing;
  try {
    return await prisma.conversation.create({
      data: {
        key,
        type,
        propertyId: propertyId ?? null,
        participants: { create: [{ userId: a }, { userId: b }] },
      },
    });
  } catch {
    // Concurrent creation hit the unique key — return the winner.
    return prisma.conversation.findUniqueOrThrow({ where: { key } });
  }
}
