import { it } from 'node:test';
import assert from 'node:assert/strict';
import { checkTarget, insertActivities, planActivities } from '../prisma/development-activities.js';
import { members } from '../prisma/development-members.js';
import { computeMaxConcurrentUsage } from '../src/utils/equipmentUsage.js';

const plan = planActivities(new Date('2026-12-28T20:00:00Z'));
function fake() {
  const rows = {};
  const tx = {};
  for (const model of ['event', 'equipment', 'eventService', 'assignment', 'eventEquipment', 'service']) {
    const list = rows[model] = [];
    const create = ({ data }) => {
      const row = { ...data, id: list.length + 1 };
      list.push(row);
      return row;
    };
    tx[model] = {
      findMany: () => list, create, createMany: ({ data }) => data.forEach((item) => create({ data: item })),
      upsert: (args) => list.find((r) => r.name === args.where.name) ?? create({ data: args.create }),
    };
  }
  tx.user = { findMany: () => members.map((m, i) => ({ ...m, member: { ...m, id: i + 101 } })) };
  return { rows, tx };
}

it('membatasi tujuan ke simdok_dev lokal', () => {
  const env = { NODE_ENV: 'development', DATABASE_URL: 'mysql://localhost/simdok_dev' };
  checkTarget(env);
  for (const url of ['mysql://localhost/simdok', 'mysql://remote/simdok_dev', 'mysql://localhost/simdok_dev?x=y']) {
    assert.throws(() => checkTarget({ ...env, DATABASE_URL: url }));
  }
  assert.throws(() => checkTarget({ ...env, NODE_ENV: 'production' }));
});
it('menjadwalkan dua anggota per kegiatan tanpa benturan', () => {
  assert.equal(plan.events[0].startTime.toISOString(), '2026-12-30T02:00:00.000Z');
  const end = new Map();
  for (const event of plan.events) {
    assert.ok(event.startTime < event.endTime);
    assert.equal(new Set(event.usernames).size, 2);
    for (const username of event.usernames) {
      assert.ok(!end.has(username) || end.get(username) <= event.startTime);
      end.set(username, event.endTime);
    }
  }
  assert.equal(end.size, 15);
});
it('membuat seluruh relasi dan menjaga penggunaan alat dalam batas stok', async () => {
  const { tx, rows } = fake();
  await insertActivities(tx, plan);
  assert.equal(rows.event.length, 10);
  assert.equal(rows.service.length, 5);
  assert.equal(rows.eventService.length, 10);
  assert.equal(rows.assignment.length, 20);
  assert.equal(rows.equipment.length, 15);
  assert.equal(rows.eventEquipment.length, 20);
  assert.ok(rows.assignment.every((a) => a.memberId >= 101 && a.memberId <= 115));
  for (const tool of rows.equipment) {
    const usage = rows.eventEquipment.filter((a) => a.equipmentId === tool.id)
      .map((a) => ({ ...a, event: rows.event.find((e) => e.id === a.eventId) }));
    assert.ok(usage.length && computeMaxConcurrentUsage(usage) <= tool.totalQuantity);
  }
});
it('tidak menambah atau menggeser data pada eksekusi kedua', async () => {
  const { tx, rows } = fake();
  await insertActivities(tx, plan);
  const before = structuredClone(rows);
  assert.equal((await insertActivities(tx, planActivities(new Date('2027-01-10')))).created, 0);
  assert.deepEqual(rows, before);
});
it('menolak data lain tanpa menimpanya', async () => {
  const { tx, rows } = fake();
  rows.event.push({ name: 'Kegiatan manual' });
  await assert.rejects(insertActivities(tx, plan), /sudah terisi/);
  assert.equal(rows.event.length, 1);
  assert.equal(rows.equipment.length, 0);
});
it('memeriksa anggota sebelum menulis', async () => {
  const { tx, rows } = fake();
  tx.user.findMany = () => [];
  await assert.rejects(insertActivities(tx, plan), /DB-03/);
  assert.equal(rows.equipment.length, 0);
});
