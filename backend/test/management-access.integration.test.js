import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

it('restricts management reads and protects ADMIN account targets in MySQL', {
  skip: process.env.SIMDOK_MANAGEMENT_ACCESS_DB_TEST !== '1',
}, async () => {
  const fixture = { userIds: [] };

  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'),
      'Use an isolated local database with a name ending in _test.',
    );

    async function login(identifier, password, role) {
      const result = await request(app).post('/api/auth/login').send({ identifier, password });
      assert.equal(result.status, 200);
      assert.equal(result.body.data.user.role, role);
      return `Bearer ${result.body.data.accessToken}`;
    }

    const adminAuth = await login(
      process.env.SIMDOK_ADMIN_USERNAME.trim(),
      process.env.SIMDOK_ADMIN_PASSWORD,
      'ADMIN',
    );

    const suffix = randomUUID();
    const password = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    const member = await prisma.member.create({
      data: { fullName: `Management Access ${suffix}`, division: 'FOTOGRAFI' },
    });
    fixture.memberId = member.id;

    const memberAccount = await prisma.user.create({
      data: {
        name: member.fullName,
        username: `mgmt-member-${suffix}`,
        email: `mgmt-member-${suffix}@example.test`,
        passwordHash,
        role: 'ANGGOTA',
        memberId: member.id,
      },
    });
    fixture.userIds.push(memberAccount.id);

    // Use a disposable ADMIN target so a regression cannot change the seeded administrator.
    const targetAdmin = await prisma.user.create({
      data: {
        name: 'Management Access Test Admin',
        username: `mgmt-admin-${suffix}`,
        email: `mgmt-admin-${suffix}@example.test`,
        passwordHash,
        role: 'ADMIN',
      },
    });
    fixture.userIds.push(targetAdmin.id);

    const service = await prisma.service.findFirst({ select: { id: true } });
    assert.ok(service, 'Seed the service catalog first.');
    const start = Date.now() + 86_400_000;
    const event = await prisma.event.create({
      data: {
        name: `Management Event ${suffix}`,
        startTime: new Date(start),
        endTime: new Date(start + 7_200_000),
        services: { create: { serviceId: service.id } },
      },
    });
    fixture.eventId = event.id;
    const equipment = await prisma.equipment.create({
      data: { name: `Management Equipment ${suffix}`, totalQuantity: 3 },
    });
    fixture.equipmentId = equipment.id;
    await prisma.eventEquipment.create({
      data: { eventId: event.id, equipmentId: equipment.id, quantity: 1 },
    });

    const memberAuth = await login(memberAccount.username, password, 'ANGGOTA');

    const paths = [
      '/api/members',
      `/api/members/${member.id}`,
      '/api/events',
      `/api/events/${event.id}`,
      '/api/equipment',
      `/api/equipment/${equipment.id}`,
      `/api/events/${event.id}/equipment`,
    ];

    for (const path of paths) {
      const allowed = await request(app).get(path).set('Authorization', adminAuth);
      assert.equal(allowed.status, 200, `ADMIN read: ${path}`);
      assert.equal(allowed.body.success, true);

      const forbidden = await request(app).get(path).set('Authorization', memberAuth);
      assert.equal(forbidden.status, 403, `ANGGOTA denied: ${path}`);
      assert.equal(forbidden.body.error.code, 'FORBIDDEN');
      assert.equal('data' in forbidden.body, false);

      const unauth = await request(app).get(path);
      assert.equal(unauth.status, 401, `No token: ${path}`);
      assert.equal(unauth.body.error.code, 'AUTHENTICATION_REQUIRED');
    }

    // The read-only services catalog and personal dashboard are unaffected.
    assert.equal((await request(app).get('/api/services').set('Authorization', adminAuth)).status, 200);
    assert.equal((await request(app).get('/api/services').set('Authorization', memberAuth)).status, 200);
    assert.equal((await request(app).get('/api/dashboard/me').set('Authorization', memberAuth)).status, 200);

    const forbiddenMemberPatch = await request(app)
      .patch(`/api/admin/accounts/${memberAccount.id}`)
      .set('Authorization', memberAuth)
      .send({ isActive: false });
    assert.equal(forbiddenMemberPatch.status, 403);

    for (const body of [{ isActive: false }, { newPassword: randomUUID() }]) {
      const denied = await request(app)
        .patch(`/api/admin/accounts/${targetAdmin.id}`)
        .set('Authorization', adminAuth)
        .send(body);
      assert.equal(denied.status, 403);
      assert.equal(denied.body.error.code, 'FORBIDDEN');
    }

    const after = await prisma.user.findUnique({ where: { id: targetAdmin.id } });
    assert.equal(after.role, 'ADMIN');
    assert.equal(after.isActive, targetAdmin.isActive);
    assert.ok(after.passwordHash === targetAdmin.passwordHash, 'ADMIN credential changed');
    assert.equal(after.updatedAt.getTime(), targetAdmin.updatedAt.getTime());

    const changedPassword = randomUUID();
    const reset = await request(app)
      .patch(`/api/admin/accounts/${memberAccount.id}`)
      .set('Authorization', adminAuth)
      .send({ newPassword: changedPassword });
    assert.equal(reset.status, 200);
    assert.equal('passwordHash' in reset.body.data, false);

    const changed = await prisma.user.findUnique({ where: { id: memberAccount.id } });
    assert.ok(await bcrypt.compare(changedPassword, changed.passwordHash));
    assert.equal(changed.mustChangePassword, true);

    const deactivate = await request(app)
      .patch(`/api/admin/accounts/${memberAccount.id}`)
      .set('Authorization', adminAuth)
      .send({ isActive: false });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.body.data.isActive, false);
  } finally {
    const errors = [];
    const attempt = async (cleanup) => {
      try { await cleanup(); } catch (error) { errors.push(error); }
    };
    try {
      if (fixture.eventId !== undefined) {
        await attempt(() => prisma.eventEquipment.deleteMany({ where: { eventId: fixture.eventId } }));
        await attempt(() => prisma.event.delete({ where: { id: fixture.eventId } }));
      }
      if (fixture.equipmentId !== undefined) {
        await attempt(() => prisma.equipment.delete({ where: { id: fixture.equipmentId } }));
      }
      if (fixture.userIds.length) {
        await attempt(() => prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } }));
      }
      if (fixture.memberId !== undefined) {
        await attempt(() => prisma.member.delete({ where: { id: fixture.memberId } }));
      }
    } finally {
      await attempt(() => prisma.$disconnect());
    }
    if (errors.length) throw new AggregateError(errors, 'Failed to clean up management access fixtures.');
  }
});
