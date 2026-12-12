import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, registerStudent, registerOwner, adminAgent, refs, PNG } from './helpers';
import { prisma } from '../src/lib/prisma';

async function listing(extra: Record<string, unknown> = {}) {
  const { adypu, lohegaon } = await refs();
  return {
    title: '2BHK near ADYPU campus', description: 'Bright, well-ventilated 2BHK flat, ten minutes walk from campus, with a quiet study corner and good water supply.',
    addressLine: 'Flat 4, Example Residency, Lohegaon', showExactAddress: false, locationId: lohegaon.id, nearbyCollegeId: adypu.id,
    landmark: 'Near the main gate', rent: 14000, deposit: 28000, maintenance: 800, propertyType: 'APARTMENT', bedrooms: 2, bathrooms: 2,
    availableRooms: 2, furnishing: 'SEMI_FURNISHED', sharedAccommodation: true, amenities: ['Wi-Fi', 'Geyser'], rules: 'No smoking indoors.',
    availableFrom: '2027-06-01', ...extra,
  };
}

describe('property marketplace & moderation', () => {
  it('owner creates → pending (hidden) → admin approves → searchable → enquiry → conversation', async () => {
    const owner = await registerOwner();
    const admin = await adminAgent();
    const student = await registerStudent();

    const bad = await owner.agent.post('/api/properties').send({ title: 'x' });
    expect(bad.status).toBe(400);

    const created = await owner.agent.post('/api/properties').send(await listing());
    expect(created.status).toBe(201);
    const id = created.body.property.id;
    expect(created.body.property.status).toBe('PENDING');

    const img = await owner.agent.post(`/api/properties/${id}/images`).attach('images', PNG, 'a.png').attach('images', PNG, 'b.png');
    expect(img.status).toBe(201);
    expect(img.body.images).toHaveLength(2);
    expect((await owner.agent.post(`/api/properties/${id}/images`).attach('images', Buffer.from('%PDF-1.4 fake pdf here'), 'x.pdf')).status).toBe(400);

    // Not public while pending
    expect((await request(app).get(`/api/properties/${id}`)).status).toBe(404);
    expect((await request(app).get('/api/properties')).body.items.map((p: any) => p.id)).not.toContain(id);

    // Other owner cannot edit
    const other = await registerOwner();
    expect((await other.agent.put(`/api/properties/${id}`).send(await listing())).status).toBe(403);

    expect((await admin.post(`/api/admin/properties/${id}/reject`).send({})).status).toBe(400); // reason required
    await admin.post(`/api/admin/properties/${id}/approve`).send({}).expect(200);
    expect((await owner.agent.get('/api/notifications')).body.items[0].type).toBe('LISTING_APPROVED');

    const pub = await request(app).get(`/api/properties/${id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.property.address).toBeNull(); // exact address hidden by default
    expect(JSON.stringify(pub.body)).not.toContain(owner.email);
    expect(JSON.stringify(pub.body)).not.toContain('9123456780');

    const search = await request(app).get('/api/properties?q=lohegaon&maxRent=15000&type=APARTMENT&furnishing=SEMI_FURNISHED&bedrooms=2&shared=true');
    expect(search.body.items.map((p: any) => p.id)).toContain(id);
    const tooCheap = await request(app).get('/api/properties?maxRent=10000');
    expect(tooCheap.body.items.map((p: any) => p.id)).not.toContain(id);
    const verified = await request(app).get('/api/properties?verifiedOwner=true');
    expect(verified.body.items.map((p: any) => p.id)).not.toContain(id);

    // Save
    await student.agent.put(`/api/favourites/properties/${id}`).expect(200);
    await student.agent.put(`/api/favourites/properties/${id}`).expect(200);
    expect((await student.agent.get('/api/favourites/properties')).body.items).toHaveLength(1);

    // Enquiry
    const enq = await student.agent.post(`/api/properties/${id}/enquiries`).send({ message: 'Is the room still available for June?' });
    expect(enq.status).toBe(201);
    const again = await student.agent.post(`/api/properties/${id}/enquiries`).send({ message: 'Following up on my question.' });
    expect(again.status).toBe(200);
    expect(again.body.conversationId).toBe(enq.body.conversationId);
    const enquiries = await owner.agent.get(`/api/properties/${id}/enquiries`);
    expect(enquiries.body.items).toHaveLength(1);
    const thread = await owner.agent.get(`/api/messages/conversations/${enq.body.conversationId}`);
    expect(thread.body.messages).toHaveLength(2);
    await owner.agent.post(`/api/messages/conversations/${enq.body.conversationId}/messages`).send({ body: 'Yes, available from June 1.' }).expect(201);

    const dash = await owner.agent.get('/api/owners/dashboard');
    expect(dash.body.stats).toMatchObject({ total: 1, active: 1, pending: 0, enquiries: 1 });

    // Edit sends it back to review
    const edit = await owner.agent.put(`/api/properties/${id}`).send(await listing({ rent: 13000 }));
    expect(edit.body.property.status).toBe('PENDING');
    await admin.post(`/api/admin/properties/${id}/approve`).send({}).expect(200);

    // Availability
    await owner.agent.patch(`/api/properties/${id}/availability`).send({ availability: 'RENTED' }).expect(200);
    expect((await request(app).get('/api/properties')).body.items.map((p: any) => p.id)).not.toContain(id);

    // Report + admin resolves
    const rep = await student.agent.post('/api/reports/properties').send({ propertyId: id, reason: 'MISLEADING_INFORMATION', details: 'Photos look different' });
    expect(rep.status).toBe(201);
    expect((await student.agent.post('/api/reports/properties').send({ propertyId: id, reason: 'SPAM' })).status).toBe(409);
    expect((await admin.patch(`/api/admin/reports/property/${rep.body.id}`).send({ status: 'RESOLVED' })).status).toBe(400);
    await admin.patch(`/api/admin/reports/property/${rep.body.id}`).send({ status: 'RESOLVED', resolutionNote: 'Owner updated photos' }).expect(200);

    // Delete
    await owner.agent.delete(`/api/properties/${id}`).expect(200);
    expect(await prisma.property.findUnique({ where: { id } })).toBeNull();
  });

  it('sorting and pagination', async () => {
    const owner = await registerOwner();
    const admin = await adminAgent();
    const ids: string[] = [];
    for (const rent of [7000, 21000, 11000]) {
      const r = await owner.agent.post('/api/properties').send(await listing({ rent, title: `Sorting test listing ${rent}` }));
      ids.push(r.body.property.id);
      await admin.post(`/api/admin/properties/${r.body.property.id}/approve`).send({});
    }
    const asc = (await request(app).get('/api/properties?sort=rent_asc&pageSize=48&q=Sorting test')).body.items.map((p: any) => p.rent);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = (await request(app).get('/api/properties?sort=rent_desc&pageSize=48')).body.items.map((p: any) => p.rent);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    const page = await request(app).get('/api/properties?pageSize=2&page=1');
    expect(page.body.items).toHaveLength(2);
    expect(page.body.totalPages).toBeGreaterThanOrEqual(2);
  });
});

describe('verification & admin', () => {
  it('student submits ID → document private → admin approves → verified badge', async () => {
    const s = await registerStudent();
    const admin = await adminAgent();
    expect((await s.agent.post('/api/verifications').field('method', 'STUDENT_ID')).status).toBe(400);
    expect((await s.agent.post('/api/verifications').field('method', 'COLLEGE_EMAIL').field('collegeEmail', 'me@gmail.com')).status).toBe(400);
    const sub = await s.agent.post('/api/verifications').field('method', 'STUDENT_ID').field('studentIdNumber', 'ADY123').attach('document', PNG, 'id.png');
    expect(sub.status).toBe(201);
    expect((await s.agent.post('/api/verifications').field('method', 'STUDENT_ID').attach('document', PNG, 'id.png')).status).toBe(409);

    const mine = await s.agent.get('/api/verifications/me');
    expect(mine.body.status).toBe('PENDING');
    expect(JSON.stringify(mine.body)).not.toMatch(/local:|verification\//);

    // only admins can fetch the document
    expect((await s.agent.get(`/api/admin/verifications/${sub.body.id}/document`)).status).toBe(403);
    const doc = await admin.get(`/api/admin/verifications/${sub.body.id}/document`);
    expect(doc.status).toBe(200);
    expect(doc.headers['cache-control']).toBe('no-store');
    // private docs are never under the public static path
    const row = await prisma.verificationRequest.findUniqueOrThrow({ where: { id: sub.body.id } });
    expect((await request(app).get(`/uploads/${row.documentKey!.replace('local:', '')}`)).status).toBe(404);

    // Not verified before approval
    const viewer = await registerStudent();
    expect((await viewer.agent.get(`/api/students/${s.user.id}`)).body.profile.verified).toBe(false);
    await admin.post(`/api/admin/verifications/${sub.body.id}/approve`).send({}).expect(200);
    expect((await viewer.agent.get(`/api/students/${s.user.id}`)).body.profile.verified).toBe(true);
    expect((await s.agent.get('/api/notifications')).body.items[0].type).toBe('VERIFICATION_APPROVED');
  });

  it('rejection requires a reason and allows resubmission', async () => {
    const s = await registerStudent();
    const admin = await adminAgent();
    const sub = await s.agent.post('/api/verifications').field('method', 'COLLEGE_EMAIL').field('collegeEmail', 'asha@adypu.edu.in');
    expect(sub.status).toBe(201);
    expect((await admin.post(`/api/admin/verifications/${sub.body.id}/reject`).send({})).status).toBe(400);
    await admin.post(`/api/admin/verifications/${sub.body.id}/reject`).send({ reason: 'Email domain could not be confirmed' }).expect(200);
    expect((await s.agent.get('/api/verifications/me')).body.status).toBe('REJECTED');
    expect((await s.agent.post('/api/verifications').field('method', 'COLLEGE_EMAIL').field('collegeEmail', 'asha@adypu.edu.in')).status).toBe(201);
  });

  it('admin suspends (signs out immediately) and reactivates; actions are audited', async () => {
    const s = await registerStudent();
    const admin = await adminAgent();
    const users = await admin.get(`/api/admin/users?q=${encodeURIComponent(s.email)}`);
    expect(users.body.items).toHaveLength(1);
    expect((await admin.post(`/api/admin/users/${s.user.id}/suspend`).send({})).status).toBe(400);
    await admin.post(`/api/admin/users/${s.user.id}/suspend`).send({ reason: 'Spam messages' }).expect(200);
    expect((await s.agent.get('/api/auth/me')).body.user).toBeNull();
    expect((await request(app).post('/api/auth/login').send({ email: s.email, password: 'Passw0rd!' })).status).toBe(403);
    await admin.post(`/api/admin/users/${s.user.id}/reactivate`).send({}).expect(200);
    expect((await request(app).post('/api/auth/login').send({ email: s.email, password: 'Passw0rd!' })).status).toBe(200);
    const detail = await admin.get(`/api/admin/users/${s.user.id}`);
    expect(detail.body.actions.map((a: any) => a.action)).toEqual(['USER_REACTIVATED', 'USER_SUSPENDED']);
    const stats = await admin.get('/api/admin/stats');
    expect(stats.body.stats.students).toBeGreaterThan(0);
  });

  it('contact form stores submissions; account deletion erases personal data', async () => {
    const res = await request(app).post('/api/contact').send({ name: 'Visitor Name', email: 'v@example.com', subject: 'Question', message: 'How does verification work?' });
    expect(res.status).toBe(201);
    const s = await registerStudent();
    expect((await s.agent.delete('/api/users/me').send({ password: 'wrong' })).status).toBe(400);
    await s.agent.delete('/api/users/me').send({ password: 'Passw0rd!' }).expect(200);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: s.user.id }, include: { studentProfile: true } });
    expect(u.status).toBe('DEACTIVATED');
    expect(u.email).not.toBe(s.email);
    expect(u.phone).toBeNull();
    expect(u.studentProfile!.visibility).toBe('HIDDEN');
    expect((await request(app).post('/api/auth/login').send({ email: s.email, password: 'Passw0rd!' })).status).toBe(401);
  });
});
