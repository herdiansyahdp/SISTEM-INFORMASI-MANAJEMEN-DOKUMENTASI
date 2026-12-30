import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

it('preserves linked records and validates partial equipment overlaps in MySQL', {
  skip: process.env.SIMDOK_BUSINESS_INTEGRITY_DB_TEST !== '1',
}, async () => {
  const fixture = { memberIds: [], userIds: [], eventIds: [], assignmentIds: [], taskIds: [], historyIds: [], equipmentIds: [] };
  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'), 'Use an isolated local database ending in _test.');
    const login = await request(app).post('/api/auth/login').send({
      identifier: process.env.SIMDOK_ADMIN_USERNAME.trim(), password: process.env.SIMDOK_ADMIN_PASSWORD,
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.role, 'ADMIN');
    const auth = `Bearer ${login.body.data.accessToken}`;
    const remove = (path) => request(app).delete(path).set('Authorization', auth);
    const suffix = randomUUID();
    const members = [];
    for (let i = 0; i < 2; i += 1) {
      const member = await prisma.member.create({ data: { fullName: `Integrity ${suffix} ${i}`, division: 'FOTOGRAFI' } });
      fixture.memberIds.push(member.id);
      members.push(member);
    }
    const username = `integrity-${suffix}`;
    const user = await prisma.user.create({ data: {
      name: members[0].fullName, username, email: `${username}@example.test`,
      passwordHash: await bcrypt.hash(randomUUID(), 12), role: 'ANGGOTA', memberId: members[0].id, isActive: false,
    } });
    fixture.userIds.push(user.id);
    const memberBlocked = await remove(`/api/members/${members[0].id}`);
    assert.equal(memberBlocked.status, 409);
    assert.equal(memberBlocked.body.error.code, 'MEMBER_HAS_DEPENDENCIES');
    assert.ok(await prisma.member.findUnique({ where: { id: members[0].id } }));
    assert.equal((await prisma.user.findUnique({ where: { id: user.id } })).memberId, members[0].id);

    const base = Date.now() + 86_400_000;
    const events = [];
    for (const [i, [start, end]] of [[0, 3], [2, 5], [3, 6]].entries()) {
      const event = await prisma.event.create({ data: {
        name: `Integrity Event ${suffix} ${i}`,
        startTime: new Date(base + start * 3_600_000),
        endTime: new Date(base + end * 3_600_000),
      } });
      events.push(event);
      fixture.eventIds.push(event.id);
    }
    const service = await prisma.service.findUnique({ where: { name: 'FOTOGRAFI' } });
    assert.ok(service, 'Seed the service catalog before this test.');
    const task = await prisma.eventTask.create({ data: { eventId: events[0].id, serviceId: service.id } });
    fixture.taskIds.push(task.id);
    const eventBlocked = await remove(`/api/events/${events[0].id}`);
    assert.equal(eventBlocked.status, 409);
    assert.equal(eventBlocked.body.error.code, 'EVENT_HAS_DEPENDENCIES');
    assert.ok(await prisma.event.findUnique({ where: { id: events[0].id } }));
    assert.ok(await prisma.eventTask.findUnique({ where: { id: task.id } }));

    const assignment = await prisma.assignment.create({ data: { memberId: members[1].id, eventId: events[1].id } });
    fixture.assignmentIds.push(assignment.id);
    const history = await prisma.assignmentStatusHistory.create({ data: { assignmentId: assignment.id, toStatus: 'MENUNGGU_KONFIRMASI' } });
    fixture.historyIds.push(history.id);
    const assignmentBlocked = await remove(`/api/assignments/${assignment.id}`);
    assert.equal(assignmentBlocked.status, 409);
    assert.equal(assignmentBlocked.body.error.code, 'ASSIGNMENT_HAS_HISTORY');
    assert.ok(await prisma.assignment.findUnique({ where: { id: assignment.id } }));
    assert.ok(await prisma.assignmentStatusHistory.findUnique({ where: { id: history.id } }));

    const equipment = await prisma.equipment.create({ data: { name: `Integrity equipment ${suffix}`, totalQuantity: 3 } });
    fixture.equipmentIds.push(equipment.id);
    const allocate = (eventId, quantity, equipmentId = equipment.id) => request(app).post(`/api/events/${eventId}/equipment`)
      .set('Authorization', auth).send({ equipmentId, quantity });
    assert.equal((await allocate(events[0].id, 2)).status, 200);
    assert.equal((await allocate(events[2].id, 2)).status, 200);
    const allowed = await allocate(events[1].id, 1);
    assert.equal(allowed.status, 200);
    const blocked = await allocate(events[1].id, 2);
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'EQUIPMENT_STOCK_INSUFFICIENT');
    assert.equal((await prisma.eventEquipment.findUnique({ where: { eventId_equipmentId: {
      eventId: events[1].id, equipmentId: equipment.id,
    } } })).quantity, 1);
    const lower = await request(app).put(`/api/equipment/${equipment.id}`).set('Authorization', auth)
      .send({ name: equipment.name, totalQuantity: 2, description: null });
    assert.equal(lower.status, 409);
    assert.equal(lower.body.error.code, 'EQUIPMENT_QUANTITY_BELOW_ALLOCATED');
    assert.equal((await prisma.equipment.findUnique({ where: { id: equipment.id } })).totalQuantity, 3);

    // Two overlapping requests must not together reserve more than the stock.
    const concurrentEquipment = await prisma.equipment.create({ data: {
      name: `Concurrent equipment ${suffix}`, totalQuantity: 3,
    } });
    fixture.equipmentIds.push(concurrentEquipment.id);
    const results = await Promise.all([
      allocate(events[0].id, 2, concurrentEquipment.id),
      allocate(events[1].id, 2, concurrentEquipment.id),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const conflict = results.find((r) => r.status === 409);
    assert.ok(['EQUIPMENT_STOCK_INSUFFICIENT', 'EVENT_EQUIPMENT_CONCURRENT_MODIFICATION'].includes(conflict.body.error.code));
    const saved = await prisma.eventEquipment.findMany({ where: { equipmentId: concurrentEquipment.id } });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].quantity, 2);
  } finally {
    const errors = [];
    const attempt = async (fn) => { try { await fn(); } catch (error) { errors.push(error); } };
    const deleteIds = async (model, ids) => {
      if (ids.length) await attempt(() => model.deleteMany({ where: { id: { in: ids } } }));
    };
    await deleteIds(prisma.assignmentStatusHistory, fixture.historyIds);
    await deleteIds(prisma.assignment, fixture.assignmentIds);
    await deleteIds(prisma.eventTask, fixture.taskIds);
    await deleteIds(prisma.user, fixture.userIds);
    await deleteIds(prisma.member, fixture.memberIds);
    if (fixture.eventIds.length) await attempt(() => prisma.eventEquipment.deleteMany({ where: { eventId: { in: fixture.eventIds } } }));
    await deleteIds(prisma.event, fixture.eventIds);
    await deleteIds(prisma.equipment, fixture.equipmentIds);
    await attempt(() => prisma.$disconnect());
    if (errors.length) throw new AggregateError(errors, 'Failed to clean business integrity fixtures.');
  }
});
