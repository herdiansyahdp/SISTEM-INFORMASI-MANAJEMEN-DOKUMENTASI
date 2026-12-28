import { test } from 'node:test';
import assert from 'node:assert/strict';
import { target, verifyDemo } from '../test-support/database-integrity.js';
import { members } from '../prisma/development-members.js';
import { planActivities } from '../prisma/development-activities.js';

function sample() {
  const plan = planActivities(new Date('2025-01-01T00:00:00Z'));
  const users = members.map((m, i) => ({ username: m.username, role: 'ANGGOTA',
    member: { id: i + 1, fullName: m.fullName, division: m.division } }));
  const events = plan.events.map(e => ({
    ...e, services: [{ service: { name: e.division } }],
    assignments: e.usernames.map(n => ({ memberId: users.find(u => u.username === n).member.id })),
    equipment: e.tools.map(name => ({ equipment: { name }, quantity: 1 })),
  }));
  return { users, events, equipment: plan.equipment };
}

test('membatasi mode tulis ke database uji lokal', () => {
  const env = { NODE_ENV: 'test', SIMDOK_DB05_MODE: 'write',
    DATABASE_URL: 'mysql://localhost:3306/simdok_integrity_test' };
  assert.equal(target(env), 'simdok_integrity_test');
  for (const url of ['localhost:3306/simdok', 'localhost:3306/simdok_dev',
    'example.org:3306/simdok_integrity_test', 'localhost:3306/simdok_integrity_test?x=1']) {
    assert.throws(() => target({ ...env, DATABASE_URL: 'mysql://' + url }));
  }
  assert.throws(() => target({ ...env, NODE_ENV: 'production' }));
  assert.equal(target({ NODE_ENV: 'development', SIMDOK_DB05_MODE: 'read',
    DATABASE_URL: 'mysql://127.0.0.1:3306/simdok_dev' }), 'simdok_dev');
});

test('menerima jadwal lama dengan batas waktu bersebelahan', () => {
  const data = sample();
  data.events[1].startTime = data.events[0].endTime;
  verifyDemo(data);
});

for (const [label, edit, reason] of [
  ['akun tanpa anggota', d => { d.users[0].member = null; }, /relasi/],
  ['kegiatan ganda', d => d.events.push(d.events[0]), /Wisuda/],
  ['layanan hilang', d => d.events[0].services.pop(), /Layanan/],
  ['penugasan ganda', d => { d.events[0].assignments[1] = d.events[0].assignments[0]; }, /Penugasan/],
  ['jadwal bentrok', d => { d.events[1].startTime = d.events[0].startTime; }, /Benturan/],
  ['alat hilang', d => d.events[0].equipment.pop(), /Alat/],
  ['jumlah salah', d => { d.events[0].equipment[0].quantity = 0; }, /Alokasi/],
  ['stok habis', d => { d.equipment[0].totalQuantity = 0; }, /Stok/],
]) {
  test('menolak ' + label, () => {
    const data = sample();
    edit(data);
    assert.throws(() => verifyDemo(data), reason);
  });
}
