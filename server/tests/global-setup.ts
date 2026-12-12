import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://rentora@localhost:5433/rentora_test';

export default async function setup() {
  if (!/_test\b/.test(TEST_DB)) throw new Error('Refusing to run tests against a database whose name does not end in _test');
  const env = { ...process.env, DATABASE_URL: TEST_DB };
  execSync('npx prisma migrate deploy', { env, stdio: 'ignore' });
  const prisma = new PrismaClient({ datasourceUrl: TEST_DB });
  const tables: { tablename: string }[] = await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  await prisma.$disconnect();
  execSync('npx tsx prisma/seed.ts', { env, stdio: 'ignore' });
}
