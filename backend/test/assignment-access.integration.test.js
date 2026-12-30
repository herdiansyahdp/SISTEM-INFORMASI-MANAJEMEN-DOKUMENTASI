import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

it('restricts global assignments to ADMIN and isolates two member dashboards in MySQL', {
  skip: process.env.SIMDOK_ASSIGNMENT_ACCESS_DB_TEST !== '1',
}, async () => {
  const fixture = { memberIds: [], userIds: [], eventIds: [] };

  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'),
      'Use an isolated local database with a name ending in _test.',
    );

    async function login(identifier, password, role) {
      const result = await request(app)
        .post('/api/auth/login')
        .send({ identifier, password });
      assert.equal(result.status, 200);
      assert.equal(result.body.data.user.role, role);
      return `Bearer ${result.body.data.accessToken}`;
    }

    const adminAuth = await login(
      process.env.SIMDOK_ADMIN_USERNAME.trim(),
      process.env.SIMDOK_ADMIN_PASSWORD,
      'ADMIN',
    );

    const members = [];
    for (let i = 0; i < 2; i += 1) {
      const suffix = randomUUID();
      const username = `access-${suffix}`;
      const password = randomUUID();
      const member = await prisma.member.create({
        data: { fullName: `Assignment Access ${suffix}`, division: 'FOTOGRAFI' },
      });
      fixture.memberIds.push(member.id);

      const user = await prisma.user.create({
        data: {
          name: member.fullName,
          username,
          email: `${username}@example.test`,
          passwordHash: await bcrypt.hash(password, 12),
          role: 'ANGGOTA',
          memberId: member.id,
        },
      });
      fixture.userIds.push(user.id);

      const start = Date.now() + (i + 1) * 86_400_000;
      const event = await prisma.event.create({
        data: {
          name: `Assignment Access Event ${suffix}`,
          startTime: new Date(start),
          endTime: new Date(start + 7_200_000),
        },
      });
      fixture.eventIds.push(event.id);

      const assigned = await request(app)
        .post('/api/assignments')
        .set('Authorization', adminAuth)
        .send({ memberId: member.id, eventId: event.id });
      assert.equal(assigned.status, 201);
      assert.equal(assigned.body.data.memberId, member.id);
      members.push({
        memberId: member.id,
        eventId: event.id,
        assignmentId: assigned.body.data.id,
        authorization: await login(username, password, 'ANGGOTA'),
      });
    }

    // Pagination and detail are still available to ADMIN.
    const list = await request(app)
      .get('/api/assignments?page=1&limit=20')
      .set('Authorization', adminAuth);
    assert.equal(list.status, 200);
    assert.equal(list.body.data.pagination.page, 1);
    assert.equal(list.body.data.pagination.limit, 20);
    const listedIds = list.body.data.items.map(({ id }) => id);

    for (const member of members) {
      assert.ok(listedIds.includes(member.assignmentId));
      const detail = await request(app)
        .get(`/api/assignments/${member.assignmentId}`)
        .set('Authorization', adminAuth);
      assert.equal(detail.status, 200);
      assert.equal(detail.body.data.memberId, member.memberId);
    }

    for (const path of ['/api/assignments', `/api/assignments/${members[0].assignmentId}`]) {
      const unauth = await request(app).get(path);
      assert.equal(unauth.status, 401);
      assert.equal(unauth.body.error.code, 'AUTHENTICATION_REQUIRED');
    }

    for (const [i, member] of members.entries()) {
      const other = members[1 - i];
      for (const path of [
        '/api/assignments',
        `/api/assignments/${member.assignmentId}`,
        `/api/assignments/${other.assignmentId}`,
      ]) {
        const forbidden = await request(app)
          .get(path)
          .set('Authorization', member.authorization);
        assert.equal(forbidden.status, 403);
        assert.equal(forbidden.body.error.code, 'FORBIDDEN');
        assert.equal('data' in forbidden.body, false);
      }

      for (const path of ['/api/dashboard/me', `/api/dashboard/me?memberId=${other.memberId}`]) {
        const dashboard = await request(app)
          .get(path)
          .set('Authorization', member.authorization);
        assert.equal(dashboard.status, 200);
        const { upcomingAssignments, activeAssignments, pendingConfirmations } = dashboard.body.data;
        assert.deepEqual(upcomingAssignments.map(({ id }) => id), [member.assignmentId]);
        assert.equal(upcomingAssignments[0].eventId, member.eventId);
        assert.equal(upcomingAssignments[0].eventTask, null);
        assert.ok([...upcomingAssignments, ...activeAssignments, ...pendingConfirmations]
          .every((assignment) => assignment.memberId === member.memberId));
      }
    }
  } finally {
    const cleanupErrors = [];
    const attempt = async (cleanup) => {
      try { await cleanup(); } catch (error) { cleanupErrors.push(error); }
    };

    try {
      if (fixture.memberIds.length) {
        await attempt(() => prisma.assignment.deleteMany({ where: { memberId: { in: fixture.memberIds } } }));
      }
      if (fixture.userIds.length) {
        await attempt(() => prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } }));
      }
      if (fixture.memberIds.length) {
        await attempt(() => prisma.member.deleteMany({ where: { id: { in: fixture.memberIds } } }));
      }
      if (fixture.eventIds.length) {
        await attempt(() => prisma.event.deleteMany({ where: { id: { in: fixture.eventIds } } }));
      }
    } finally {
      await attempt(() => prisma.$disconnect());
    }

    if (cleanupErrors.length) {
      throw new AggregateError(cleanupErrors, 'Failed to clean up assignment access fixtures.');
    }
  }
});
