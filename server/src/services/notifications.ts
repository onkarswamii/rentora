import type { NotificationType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitToUser } from './realtime';

export async function notify(userId: string, type: NotificationType, title: string, body?: string, link?: string) {
  const n = await prisma.notification.create({ data: { userId, type, title, body, link } });
  emitToUser(userId, 'notification', n);
  return n;
}
