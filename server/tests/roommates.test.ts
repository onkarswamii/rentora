import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, registerStudent, refs, registerOwner, PNG } from './helpers';

const lifestyle = { cleanliness: 4, noiseTolerance: 2, sleepSchedule: 'EARLY_BIRD', studyHabit: 'QUIET_AT_HOME', smoking: 'NON_SMOKER', food: 'VEGETARIAN', socialStyle: 'AMBIVERT', pets: 'NO_PETS', guests: 'RARELY' };

async function profile(agent: any, extra: Record<string, unknown> = {}) {
  const { adypu, lohegaon } = await refs();
  const res = await agent.put('/api/students/me').send({
    displayName: 'Asha', collegeId: adypu.id, course: 'B.Tech', yearOfStudy: 2, currentLocation: 'Nashik', preferredLocationId: lohegaon.id,
    bio: 'Second-year CSE student who likes quiet evenings and early mornings.', budgetMin: 6000, budgetMax: 9000,
    moveInDate: '2027-06-01', accommodationType: 'FLAT', roomSharing: 'SHARED_ROOM', visibility: 'STUDENTS_ONLY', preference: lifestyle, ...extra,
  });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return res.body.user;
}

describe('student profile & roommate discovery', () => {
  it('updates profile, computes completion, uploads a photo', async () => {
    const { agent } = await registerStudent();
    const u = await profile(agent);
    expect(u.student.budgetMax).toBe(9000);
    expect(u.student.preference.food).toBe('VEGETARIAN');
    expect(u.student.completion.percent).toBe(92); // everything except photo
    const up = await agent.post('/api/students/me/photo').attach('photo', PNG, 'me.png');
    expect(up.status).toBe(200);
    expect(up.body.user.student.photoUrl).toMatch(/\/uploads\/profiles\//);
    expect(up.body.user.student.completion.percent).toBe(100);
    const bad = await agent.post('/api/students/me/photo').attach('photo', Buffer.from('not an image at all'), 'x.png');
    expect(bad.status).toBe(400);
  });

  it('rejects an inverted budget range', async () => {
    const { agent } = await registerStudent();
    const res = await agent.put('/api/students/me').send({ displayName: 'A', budgetMin: 9000, budgetMax: 5000 });
    expect(res.status).toBe(400);
  });

  it('ranks matches, applies filters, hides hidden profiles, never exposes contact details', async () => {
    const { viman } = await refs();
    const viewer = await registerStudent();
    await profile(viewer.agent);
    const close = await registerStudent({ fullName: 'Close Match' });
    await profile(close.agent, { displayName: 'Close' });
    const far = await registerStudent({ fullName: 'Far Match' });
    await profile(far.agent, { displayName: 'Far', budgetMin: 18000, budgetMax: 25000, preferredLocationId: viman.id, preference: { ...lifestyle, smoking: 'SMOKER', food: 'NON_VEGETARIAN' } });
    const hidden = await registerStudent({ fullName: 'Hidden Person' });
    await profile(hidden.agent, { displayName: 'Hidden', visibility: 'HIDDEN' });

    const res = await viewer.agent.get('/api/roommates?pageSize=48');
    expect(res.status).toBe(200);
    const names = res.body.items.map((i: any) => i.displayName);
    expect(names).not.toContain('Hidden');
    const iClose = res.body.items.findIndex((i: any) => i.userId === close.user.id);
    const iFar = res.body.items.findIndex((i: any) => i.userId === far.user.id);
    expect(iClose).toBeGreaterThanOrEqual(0);
    expect(iClose).toBeLessThan(iFar);
    expect(res.body.items[iClose].compatibility.score).toBeGreaterThan(res.body.items[iFar].compatibility.score);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(close.email);
    expect(json).not.toContain('9876543210');
    expect(json).not.toContain('Close Match');

    const filtered = await viewer.agent.get(`/api/roommates?locationId=${viman.id}&pageSize=48`);
    expect(filtered.body.items.every((i: any) => i.preferredLocation.id === viman.id)).toBe(true);
    const nonSmoker = await viewer.agent.get('/api/roommates?nonSmoker=true&pageSize=48');
    expect(nonSmoker.body.items.map((i: any) => i.userId)).not.toContain(far.user.id);
    const budget = await viewer.agent.get('/api/roommates?budgetMax=10000&pageSize=48');
    expect(budget.body.items.map((i: any) => i.userId)).not.toContain(far.user.id);

    expect((await viewer.agent.get(`/api/students/${hidden.user.id}`)).status).toBe(404);
    const detail = await viewer.agent.get(`/api/students/${close.user.id}`);
    expect(detail.body.compatibility.factors).toHaveLength(5);
    expect(detail.body.profile.gender).toBeNull();
  });

  it('owners cannot browse students', async () => {
    const o = await registerOwner();
    expect((await o.agent.get('/api/roommates')).status).toBe(403);
  });

  it('saved students persist and are not duplicated', async () => {
    const a = await registerStudent();
    const b = await registerStudent();
    await profile(b.agent);
    await a.agent.put(`/api/favourites/students/${b.user.id}`).expect(200);
    await a.agent.put(`/api/favourites/students/${b.user.id}`).expect(200);
    let list = await a.agent.get('/api/favourites/students');
    expect(list.body.items).toHaveLength(1);
    // persists across logout/login
    await a.agent.post('/api/auth/logout');
    await a.agent.post('/api/auth/login').send({ email: a.email, password: 'Passw0rd!' });
    list = await a.agent.get('/api/favourites/students');
    expect(list.body.items).toHaveLength(1);
    await a.agent.delete(`/api/favourites/students/${b.user.id}`).expect(200);
    expect((await a.agent.get('/api/favourites/students')).body.items).toHaveLength(0);
  });
});

describe('connections and messaging', () => {
  it('request → no messaging yet → accept → chat persists → authorization enforced', async () => {
    const a = await registerStudent();
    const b = await registerStudent();
    const c = await registerStudent();

    const blocked = await a.agent.post('/api/messages/conversations').send({ userId: b.user.id });
    expect(blocked.status).toBe(403);

    const req1 = await a.agent.post('/api/connections').send({ receiverId: b.user.id, message: 'Hi! Looking near Lohegaon too?' });
    expect(req1.status).toBe(201);
    expect((await a.agent.post('/api/connections').send({ receiverId: b.user.id })).status).toBe(409);

    const inc = await b.agent.get('/api/connections');
    expect(inc.body.incoming).toHaveLength(1);
    const notifs = await b.agent.get('/api/notifications');
    expect(notifs.body.items[0].type).toBe('CONNECTION_REQUEST');
    expect(notifs.body.unread).toBe(1);

    const acc = await b.agent.post(`/api/connections/${req1.body.request.id}/accept`);
    expect(acc.status).toBe(200);
    const convoId = acc.body.conversationId;
    expect((await a.agent.get('/api/notifications')).body.items[0].type).toBe('CONNECTION_ACCEPTED');

    const start = await a.agent.post('/api/messages/conversations').send({ userId: b.user.id });
    expect(start.body.conversationId).toBe(convoId); // no duplicates

    const sent = await a.agent.post(`/api/messages/conversations/${convoId}/messages`).send({ body: 'Hello Asha!' });
    expect(sent.status).toBe(201);
    expect((await b.agent.get('/api/messages/unread-count')).body.count).toBe(1);

    const thread = await b.agent.get(`/api/messages/conversations/${convoId}`);
    expect(thread.body.messages.map((m: any) => m.body)).toContain('Hello Asha!');
    await b.agent.post(`/api/messages/conversations/${convoId}/read`).expect(200);
    expect((await b.agent.get('/api/messages/unread-count')).body.count).toBe(0);

    // outsider cannot read or post
    expect((await c.agent.get(`/api/messages/conversations/${convoId}`)).status).toBe(404);
    expect((await c.agent.post(`/api/messages/conversations/${convoId}/messages`).send({ body: 'x' })).status).toBe(404);
    expect((await request(app).get(`/api/messages/conversations/${convoId}`)).status).toBe(401);

    // report a message
    const msgId = thread.body.messages[0].id;
    expect((await b.agent.post('/api/reports/users').send({ reportedUserId: a.user.id, reason: 'SPAM', messageId: msgId })).status).toBe(201);
    expect((await c.agent.post('/api/reports/users').send({ reportedUserId: a.user.id, reason: 'SPAM', messageId: msgId })).status).toBe(404);

    // block ends messaging
    await b.agent.post('/api/users/blocks').send({ userId: a.user.id }).expect(200);
    expect((await a.agent.post(`/api/messages/conversations/${convoId}/messages`).send({ body: 'still there?' })).status).toBe(403);
    expect((await a.agent.post('/api/connections').send({ receiverId: b.user.id })).status).toBe(403);
    const list = await a.agent.get('/api/roommates?pageSize=48');
    expect(list.body.items.map((i: any) => i.userId)).not.toContain(b.user.id);
  });

  it('reject, cancel and remove flows', async () => {
    const a = await registerStudent();
    const b = await registerStudent();
    const r = await a.agent.post('/api/connections').send({ receiverId: b.user.id });
    await a.agent.post(`/api/connections/${r.body.request.id}/cancel`).expect(200);
    expect((await b.agent.get('/api/connections')).body.incoming).toHaveLength(0);
    const r2 = await a.agent.post('/api/connections').send({ receiverId: b.user.id });
    expect(r2.status).toBe(201);
    expect((await a.agent.post(`/api/connections/${r2.body.request.id}/accept`)).status).toBe(404); // only receiver may accept
    await b.agent.post(`/api/connections/${r2.body.request.id}/reject`).expect(200);
    const r3 = await b.agent.post('/api/connections').send({ receiverId: a.user.id });
    await a.agent.post(`/api/connections/${r3.body.request.id}/accept`).expect(200);
    expect((await a.agent.get('/api/connections')).body.accepted).toHaveLength(1);
    await a.agent.delete(`/api/connections/${r3.body.request.id}`).expect(200);
    expect((await a.agent.get('/api/connections')).body.accepted).toHaveLength(0);
  });
});
