/**
 * Creates (or promotes) an administrator. There is deliberately no public admin sign-up.
 * Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='Strong#Pass1' ADMIN_NAME='Your Name' npm run create-admin
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Rentora Admin';
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD');
  if (password.length < 12) throw new Error('Admin password must be at least 12 characters');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, passwordHash, role: 'ADMIN', fullName: name, termsAcceptedAt: new Date(), emailVerifiedAt: new Date() },
    update: { role: 'ADMIN', passwordHash, status: 'ACTIVE' },
  });
  console.log(`Admin ready: ${user.email}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
