import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

it('reports schedule-based dashboard metrics and member scope in MySQL', {
  skip: process.env.SIMDOK_DASHBOARD_DB_TEST !== '1',
}, async () => {
  const fixture = { memberIds: [], eventIds: [], userIds: [], equipmentIds: [] };
  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'), 'Use an isolated local database ending in _test.');

    async function login(identifier, password, role) {
      const r = await request(app).post('/api/auth/login').send({ identifier, password });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.user.role, role);
      return `Bearer ${r.body.data.accessToken}`;
    }
    async function dashboard(path, auth) {
      const r = await request(app).get(path).set('Authorization', auth);
      assert.equal(r.status, 200);
      return r.body.data;
    }
    const admin = await login(process.env.SIMDOK_ADMIN_USERNAME.trim(), process.env.SIMDOK_ADMIN_PASSWORD, 'ADMIN');
    const baseline = await dashboard('/api/dashboard/admin', admin);
    const suffix = randomUUID();
    const members = [];
    for (let i = 0; i < 3; i += 1) {
      const member = await prisma.member.create({ data: { fullName: `Dashboard ${suffix} ${i}`, division: 'FOTOGRAFI' } });
      fixture.memberIds.push(member.id);
      members.push(member);
    }
    const username = `dash-${suffix}`;
    const password = randomUUID();
    const user = await prisma.user.create({ data: {
      name: members[0].fullName, username, email: `${username}@example.test`,
      passwordHash: await bcrypt.hash(password, 12), role: 'ANGGOTA', memberId: members[0].id,
    } });
    fixture.userIds.push(user.id);
    const memberAuth = await login(username, password, 'ANGGOTA');

    const now = Date.now();
    const intervals = [[-60, 60], [120, 180], [-120, -60], [-30, 30]];
    const events = [];
    for (const [i, [start, end]] of intervals.entries()) {
      const event = await prisma.event.create({ data: {
        name: `Dashboard Event ${suffix} ${i}`,
        startTime: new Date(now + start * 60_000),
        endTime: new Date(now + end * 60_000),
      } });
      fixture.eventIds.push(event.id);
      events.push(event);
    }
    const active = await prisma.assignment.create({ data: { memberId: members[0].id, eventId: events[0].id } });
    assert.equal(active.status, 'MENUNGGU_KONFIRMASI');
    await prisma.assignment.create({ data: { memberId: members[1].id, eventId: events[1].id, status: 'DITERIMA' } });
    await prisma.assignment.create({ data: { memberId: members[0].id, eventId: events[2].id, status: 'BERJALAN' } });
    await prisma.assignment.create({ data: { memberId: members[0].id, eventId: events[3].id, status: 'DIBATALKAN' } });

    const equipment = await prisma.equipment.create({ data: { name: `Dashboard equipment ${suffix}`, totalQuantity: 3 } });
    fixture.equipmentIds.push(equipment.id);
    await prisma.eventEquipment.createMany({ data: [
      { eventId: events[0].id, equipmentId: equipment.id, quantity: 2 },
      { eventId: events[3].id, equipmentId: equipment.id, quantity: 1 },
    ] });

    const summary = await dashboard('/api/dashboard/admin', admin);
    assert.equal(summary.activeAssignmentsCount, baseline.activeAssignmentsCount + 1);
    assert.equal(summary.upcomingEventsCount, baseline.upcomingEventsCount + 3);
    for (const status of ['BERTUGAS', 'AKAN_BERTUGAS', 'KOSONG']) {
      assert.equal(summary.membersByStatus[status], baseline.membersByStatus[status] + 1);
    }
    const stock = summary.lowStockEquipment.find(({ id }) => id === equipment.id);
    assert.ok(stock);
    assert.equal(stock.peakAllocated, 3);
    assert.equal(stock.availableQuantity, 0);

    const personal = await dashboard(`/api/dashboard/me?memberId=${members[1].id}`, memberAuth);
    assert.deepEqual(personal.activeAssignments.map(({ id }) => id), [active.id]);
    assert.deepEqual(personal.upcomingAssignments.map(({ id }) => id), [active.id]);
    assert.equal(personal.activeAssignments[0].eventTask, null);
    assert.ok(personal.pendingConfirmations.every(({ memberId }) => memberId === members[0].id));
  } finally {
    const errors = [];
    const attempt = async (fn) => { try { await fn(); } catch (error) { errors.push(error); } };
    if (fixture.memberIds.length) await attempt(() => prisma.assignment.deleteMany({ where: { memberId: { in: fixture.memberIds } } }));
    if (fixture.userIds.length) await attempt(() => prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } }));
    if (fixture.memberIds.length) await attempt(() => prisma.member.deleteMany({ where: { id: { in: fixture.memberIds } } }));
    if (fixture.eventIds.length) await attempt(() => prisma.eventEquipment.deleteMany({ where: { eventId: { in: fixture.eventIds } } }));
    if (fixture.eventIds.length) await attempt(() => prisma.event.deleteMany({ where: { id: { in: fixture.eventIds } } }));
    if (fixture.equipmentIds.length) await attempt(() => prisma.equipment.deleteMany({ where: { id: { in: fixture.equipmentIds } } }));
    await attempt(() => prisma.$disconnect());
    if (errors.length) throw new AggregateError(errors, 'Failed to clean dashboard fixtures.');
  }
});
