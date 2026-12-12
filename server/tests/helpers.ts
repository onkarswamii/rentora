import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

export const app = createApp();
let counter = 0;
export const uniq = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function refs() {
  const colleges = await prisma.college.findMany({ orderBy: { name: 'asc' } });
  const locations = await prisma.location.findMany({ orderBy: { name: 'asc' } });
  const adypu = colleges.find((c) => c.shortName === 'ADYPU')!;
  const lohegaon = locations.find((l) => l.name === 'Lohegaon')!;
  const viman = locations.find((l) => l.name === 'Viman Nagar')!;
  return { colleges, locations, adypu, lohegaon, viman };
}

export async function registerStudent(overrides: Record<string, unknown> = {}) {
  const { adypu, lohegaon } = await refs();
  const agent = request.agent(app);
  const email = `student-${uniq()}@example.com`;
  const res = await agent.post('/api/auth/register').send({
    role: 'STUDENT',
    fullName: 'Asha Kulkarni',
    email,
    phone: '9876543210',
    password: 'Passw0rd!',
    confirmPassword: 'Passw0rd!',
    acceptTerms: true,
    collegeId: adypu.id,
    course: 'B.Tech CSE',
    yearOfStudy: 2,
    currentLocation: 'Nashik',
    preferredLocationId: lohegaon.id,
    ...overrides,
  });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, email, user: res.body.user, res };
}

export async function registerOwner() {
  const agent = request.agent(app);
  const email = `owner-${uniq()}@example.com`;
  const res = await agent.post('/api/auth/register').send({
    role: 'OWNER',
    fullName: 'Ramesh Patil',
    email,
    phone: '9123456780',
    password: 'Passw0rd!',
    confirmPassword: 'Passw0rd!',
    acceptTerms: true,
    ownerType: 'INDIVIDUAL',
  });
  if (res.status !== 201) throw new Error(`owner register failed ${JSON.stringify(res.body)}`);
  return { agent, email, user: res.body.user };
}

export async function adminAgent() {
  const email = `admin-${uniq()}@example.com`;
  await prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash('AdminPass#2026', 4), role: 'ADMIN', fullName: 'Test Admin', termsAcceptedAt: new Date() },
  });
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: 'AdminPass#2026' });
  if (res.status !== 200) throw new Error('admin login failed');
  return agent;
}

// Minimal valid PNG (1x1)
export const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex',
);
