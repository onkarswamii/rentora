import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, registerStudent, uniq, refs } from './helpers';
import { prisma } from '../src/lib/prisma';

describe('auth', () => {
  it('registers a student, hashes the password and starts a session', async () => {
    const { agent, email, user, res } = await registerStudent();
    expect(user.email).toBe(email);
    expect(user.role).toBe('STUDENT');
    expect(user.student.displayName).toBe('Asha');
    expect(res.body.emailVerification).toBe('not_configured');
    const db = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(db.passwordHash).not.toContain('Passw0rd');
    expect(db.passwordHash.startsWith('$2')).toBe(true);
    const me = await agent.get('/api/auth/me');
    expect(me.body.user.id).toBe(user.id);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  it('rejects duplicate email registrations', async () => {
    const { email } = await registerStudent();
    const { adypu, lohegaon } = await refs();
    const res = await request(app).post('/api/auth/register').send({
      role: 'STUDENT', fullName: 'Dup User', email: email.toUpperCase(), phone: '9876543210', password: 'Passw0rd!', confirmPassword: 'Passw0rd!',
      acceptTerms: true, collegeId: adypu.id, course: 'BBA', yearOfStudy: 1, currentLocation: 'Pune', preferredLocationId: lohegaon.id,
    });
    expect(res.status).toBe(409);
  });

  it('validates fields: weak password, mismatched confirm, bad email, no consent', async () => {
    const res = await request(app).post('/api/auth/register').send({
      role: 'STUDENT', fullName: 'X', email: 'not-an-email', phone: '123', password: 'weak', confirmPassword: 'nope', acceptTerms: false,
    });
    expect(res.status).toBe(400);
    const f = res.body.error.details.fields;
    expect(Object.keys(f)).toEqual(expect.arrayContaining(['fullName', 'email', 'phone', 'password', 'acceptTerms']));
  });

  it('logs in, rejects invalid credentials, logs out', async () => {
    const { email } = await registerStudent();
    const bad = await request(app).post('/api/auth/login').send({ email, password: 'Wrong1234' });
    expect(bad.status).toBe(401);
    const agent = request.agent(app);
    const ok = await agent.post('/api/auth/login').send({ email, password: 'Passw0rd!', remember: true });
    expect(ok.status).toBe(200);
    expect(ok.headers['set-cookie'][0]).toMatch(/Max-Age/i);
    expect((await agent.get('/api/auth/me')).body.user.email).toBe(email);
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
  });

  it('protects private endpoints', async () => {
    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).get('/api/roommates')).status).toBe(401);
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    const { agent } = await registerStudent();
    expect((await agent.get('/api/admin/stats')).status).toBe(403);
    expect((await agent.post('/api/properties').send({})).status).toBe(403);
  });

  it('cannot self-register as admin', async () => {
    const res = await request(app).post('/api/auth/register').send({ role: 'ADMIN', fullName: 'Evil', email: `e-${uniq()}@x.com` });
    expect(res.status).toBe(400);
  });

  it('password reset: request, reset with token, old password stops working, token single-use', async () => {
    const { email } = await registerStudent();
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(unknown.status).toBe(200);
    const r = await request(app).post('/api/auth/forgot-password').send({ email });
    expect(r.body.devResetLink).toBeTruthy();
    const token = new URL(r.body.devResetLink).searchParams.get('token');
    const reset = await request(app).post('/api/auth/reset-password').send({ token, password: 'NewPassw0rd', confirmPassword: 'NewPassw0rd' });
    expect(reset.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'Passw0rd!' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'NewPassw0rd' })).status).toBe(200);
    const again = await request(app).post('/api/auth/reset-password').send({ token, password: 'Another1x', confirmPassword: 'Another1x' });
    expect(again.status).toBe(400);
  });

  it('email verification token marks the email verified', async () => {
    const { agent, res } = await registerStudent();
    const token = new URL(res.body.devVerificationLink).searchParams.get('token');
    expect((await request(app).post('/api/auth/verify-email').send({ token })).status).toBe(200);
    expect((await agent.get('/api/auth/me')).body.user.emailVerified).toBe(true);
  });

  it('rejects cross-site state-changing requests', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'a@b.com', password: 'x' });
    expect(res.status).toBe(403);
  });

  it('suspended accounts cannot log in', async () => {
    const { email } = await registerStudent();
    await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Passw0rd!' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});
