import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { seedInitialAdmin } from '../prisma/seed-admin.js';

const env = {
  SIMDOK_ADMIN_NAME: ' Administrator Test ',
  SIMDOK_ADMIN_USERNAME: ' admin-test ',
  SIMDOK_ADMIN_EMAIL: ' ADMIN@example.test ',
  SIMDOK_ADMIN_PASSWORD: 'test-only-password',
};

function setup(existing = null) {
  const calls = { find: [], create: [], hash: [], update: [] };
  let current = existing;

  const prisma = {
    user: {
      async findFirst(query) {
        calls.find.push(query);
        if (!current) return null;
        return Object.fromEntries(Object.keys(query.select).map((key) => [key, current[key]]));
      },
      async create({ data }) {
        calls.create.push(data);
        // Mirror schema defaults so a missing explicit role fails the regression test.
        current = { role: 'ANGGOTA', isActive: true, ...data };
        return current;
      },
      async update(query) {
        calls.update.push(query);
        throw new Error('Seed must not update existing accounts.');
      },
    },
  };

  const hashPassword = async (password, cost) => {
    calls.hash.push({ password, cost });
    return 'test-hash';
  };

  return { calls, prisma, hashPassword, getCurrent: () => current };
}

const existingAdmin = {
  username: 'admin-test',
  email: 'admin@example.test',
  role: 'ADMIN',
  isActive: true,
  passwordHash: 'existing-hash',
};

describe('seed initial administrator', () => {
  it('creates a new account with explicit ADMIN role and a hashed password', async () => {
    const ctx = setup();

    await seedInitialAdmin({ ...ctx, env });

    assert.deepEqual(ctx.calls.find, [{
      where: { OR: [{ username: 'admin-test' }, { email: 'admin@example.test' }] },
      select: { username: true, email: true, role: true, isActive: true },
    }]);
    assert.deepEqual(ctx.calls.hash, [{ password: env.SIMDOK_ADMIN_PASSWORD, cost: 12 }]);
    assert.deepEqual(ctx.calls.create, [{
      name: 'Administrator Test',
      username: 'admin-test',
      email: 'admin@example.test',
      passwordHash: 'test-hash',
      role: 'ADMIN',
    }]);
    assert.equal(ctx.getCurrent().role, 'ADMIN');
    assert.equal(ctx.getCurrent().isActive, true);
    assert.equal(ctx.calls.update.length, 0);
  });

  it('rejects invalid bcrypt password lengths before hashing a new admin password', async () => {
    for (const password of ['short', 'é'.repeat(37)]) {
      const ctx = setup();
      await assert.rejects(seedInitialAdmin({ ...ctx, env: { ...env, SIMDOK_ADMIN_PASSWORD: password } }), /72 UTF-8 bytes/);
      assert.equal(ctx.calls.hash.length, 0);
      assert.equal(ctx.calls.create.length, 0);
    }
  });

  it('does not create or reset the account when the seed is run again', async () => {
    const ctx = setup();
    await seedInitialAdmin({ ...ctx, env });
    await seedInitialAdmin({ ...ctx, env: { ...env, SIMDOK_ADMIN_PASSWORD: 'another-test-password' } });

    assert.equal(ctx.calls.create.length, 1);
    assert.equal(ctx.calls.hash.length, 1);
    assert.equal(ctx.calls.update.length, 0);
    assert.equal(ctx.getCurrent().passwordHash, 'test-hash');
  });

  it('rejects an existing matching ANGGOTA account without promoting it', async () => {
    const existing = { ...existingAdmin, role: 'ANGGOTA' };
    const ctx = setup(existing);

    await assert.rejects(seedInitialAdmin({ ...ctx, env }), /not an administrator/);
    assert.equal(ctx.calls.create.length, 0);
    assert.equal(ctx.calls.hash.length, 0);
    assert.equal(ctx.calls.update.length, 0);
    assert.deepEqual(ctx.getCurrent(), existing);
  });

  it('rejects an inactive administrator without reactivating it', async () => {
    const existing = { ...existingAdmin, isActive: false };
    const ctx = setup(existing);

    await assert.rejects(seedInitialAdmin({ ...ctx, env }), /administrator is inactive/);
    assert.equal(ctx.calls.create.length, 0);
    assert.equal(ctx.calls.hash.length, 0);
    assert.equal(ctx.calls.update.length, 0);
    assert.deepEqual(ctx.getCurrent(), existing);
  });

  it('rejects an account that only matches the configured username or email', async () => {
    for (const existing of [
      { ...existingAdmin, email: 'other@example.test' },
      { ...existingAdmin, username: 'other-user' },
    ]) {
      const ctx = setup(existing);
      await assert.rejects(seedInitialAdmin({ ...ctx, env }), /already uses/);
      assert.equal(ctx.calls.create.length, 0);
      assert.equal(ctx.calls.hash.length, 0);
      assert.equal(ctx.calls.update.length, 0);
      assert.deepEqual(ctx.getCurrent(), existing);
    }
  });

  it('skips account creation when no initial admin configuration is supplied', async () => {
    const ctx = setup();
    await seedInitialAdmin({ ...ctx, env: {} });
    assert.equal(ctx.calls.find.length, 0);
    assert.equal(ctx.calls.hash.length, 0);
    assert.equal(ctx.calls.create.length, 0);
    assert.equal(ctx.calls.update.length, 0);
  });

  it('rejects partial or blank configuration before accessing the account', async () => {
    for (const invalid of [
      { SIMDOK_ADMIN_NAME: 'Admin Test' },
      { ...env, SIMDOK_ADMIN_USERNAME: ' ' },
      { ...env, SIMDOK_ADMIN_PASSWORD: ' ' },
    ]) {
      const ctx = setup();
      await assert.rejects(seedInitialAdmin({ ...ctx, env: invalid }), /Set all|blank values/);
      assert.equal(ctx.calls.find.length, 0);
      assert.equal(ctx.calls.hash.length, 0);
      assert.equal(ctx.calls.create.length, 0);
      assert.equal(ctx.calls.update.length, 0);
    }
  });
});
