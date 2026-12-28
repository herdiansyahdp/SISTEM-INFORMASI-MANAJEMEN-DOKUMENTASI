import assert from 'node:assert/strict';
import { members } from '../prisma/development-members.js';
import { planActivities } from '../prisma/development-activities.js';
import { computeMaxConcurrentUsage } from '../src/utils/equipmentUsage.js';

export function target(env) {
  const read = env.SIMDOK_DB05_MODE === 'read';
  assert.ok(read || env.SIMDOK_DB05_MODE === 'write', 'Mode DB-05 tidak dikenal');
  const name = read ? 'simdok_dev' : 'simdok_integrity_test';
  assert.equal(env.NODE_ENV, read ? 'development' : 'test');
  assert.ok(env.DATABASE_URL, 'Tetapkan DATABASE_URL di terminal');
  let url;
  try { url = new URL(env.DATABASE_URL); } catch { throw new Error("URL database tidak valid"); }
  assert.ok(url && url.protocol === 'mysql:' && ['localhost', '127.0.0.1'].includes(url.hostname)
    && url.port === '3306' && url.pathname === '/' + name && !url.search && !url.hash
    && env.DATABASE_URL.endsWith('/' + name), 'Periksa tujuan DB-05 lokal ' + name);
  return name;
}

export function verifyDemo({ users, events, equipment }) {
  const plan = planActivities();
  const ids = new Map();
  for (const m of members) {
    const u = users.find(x => x.username === m.username);
    assert.ok(u?.role === 'ANGGOTA' && u.member?.division === m.division
      && u.member.fullName === m.fullName, 'Periksa relasi ' + m.username);
    ids.set(m.username, u.member.id);
  }
  assert.equal(new Set(ids.values()).size, 15, 'Anggota demo harus berbeda');
  const schedules = new Map();
  const usage = new Map();
  for (const expected of plan.events) {
    const matches = events.filter(e => e.name === expected.name);
    assert.equal(matches.length, 1, expected.name);
    const [e] = matches;
    assert.ok(e.startTime < e.endTime, 'Jadwal tidak valid ' + e.name);
    assert.deepEqual(e.services.map(s => s.service.name), [expected.division], 'Layanan ' + e.name);
    assert.deepEqual(e.assignments.map(a => a.memberId).sort(),
      expected.usernames.map(n => ids.get(n)).sort(), 'Penugasan ' + e.name);
    for (const { memberId } of e.assignments) {
      const previous = schedules.get(memberId) ?? [];
      assert.ok(!previous.some(p => p.startTime < e.endTime && e.startTime < p.endTime),
        'Benturan anggota ' + e.name);
      schedules.set(memberId, [...previous, e]);
    }
    assert.deepEqual(e.equipment.map(a => a.equipment.name).sort(), [...expected.tools].sort(),
      'Alat ' + e.name);
    for (const { equipment: tool, quantity } of e.equipment) {
      assert.equal(quantity, 1, 'Alokasi ' + tool.name);
      if (!usage.has(tool.name)) usage.set(tool.name, []);
      usage.get(tool.name).push({ quantity, event: e });
    }
  }
  for (const { name } of plan.equipment) {
    const stock = equipment.find(t => t.name === name);
    assert.ok(stock && computeMaxConcurrentUsage(usage.get(name)) <= stock.totalQuantity,
      'Stok tidak cukup ' + name);
  }
}
