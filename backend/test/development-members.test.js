import assert from 'node:assert/strict';
import { it } from 'node:test';
import { checkEnvironment, members, seedMembers } from '../prisma/development-members.js';

const env = {
  NODE_ENV: 'development', DATABASE_URL: 'mysql://localhost/simdok_dev',
  SIMDOK_DEMO_PASSWORD: 'test-only-password',
};
const hash = async (password, cost) => {
  assert.equal(password, env.SIMDOK_DEMO_PASSWORD);
  assert.equal(cost, 12);
  return 'mock-hash';
};

function mockDatabase(rows) {
  return {
    async $transaction(run) {
      const pending = rows.slice();
      const result = await run({ user: {
        findFirst: ({ where }) => pending.find((row) =>
          row.username === where.OR[0].username || row.email === where.OR[1].email),
        create: ({ data }) => pending.push({ ...data, member: data.member.create }),
      } });
      rows.splice(0, rows.length, ...pending);
      return result;
    },
  };
}

it('menyiapkan tiga akun unik per divisi', () => {
  assert.equal(new Set(members.map((m) => m.username)).size, 15);
  assert.equal(new Set(members.map((m) => m.email)).size, 15);
  assert.deepEqual(Object.values(Object.groupBy(members, (m) => m.division))
    .map((group) => group.length), [3, 3, 3, 3, 3]);
});

it('menolak database utama, host luar dan mode produksi', () => {
  for (const DATABASE_URL of ['mysql://localhost/simdok', 'mysql://remote/simdok_dev']) {
    assert.throws(() => checkEnvironment({ ...env, DATABASE_URL }));
  }
  assert.throws(() => checkEnvironment({ ...env, NODE_ENV: 'production' }));
});

it('menolak sandi kosong, pendek, terlalu panjang atau sama dengan admin', () => {
  for (const SIMDOK_DEMO_PASSWORD of [undefined, '        ', 'short', 'é'.repeat(37)]) {
    assert.throws(() => checkEnvironment({ ...env, SIMDOK_DEMO_PASSWORD }));
  }
  assert.throws(() => checkEnvironment({ ...env, SIMDOK_ADMIN_PASSWORD: env.SIMDOK_DEMO_PASSWORD }));
});

it('membuat akun tertaut dan mempertahankan perubahan pengguna saat seed ulang', async () => {
  const rows = [];
  const db = mockDatabase(rows);
  assert.deepEqual(await seedMembers(db, env, hash), { created: 15, skipped: 0 });
  assert.ok(rows.every((r) => r.role === 'ANGGOTA' && r.member.fullName === r.name &&
    r.passwordHash === 'mock-hash' && r.mustChangePassword));
  rows[0].passwordHash = 'changed';
  rows[0].isActive = false;
  rows[0].mustChangePassword = false;
  const before = structuredClone(rows);
  assert.deepEqual(await seedMembers(db, env, hash), { created: 0, skipped: 15 });
  assert.deepEqual(rows, before);
});

it('menghentikan transaksi bila identitas sudah dipakai admin', async () => {
  const rows = [{ username: members[4].username, role: 'ADMIN' }];
  await assert.rejects(seedMembers(mockDatabase(rows), env, hash), /Konflik/);
  assert.equal(rows.length, 1);
});
