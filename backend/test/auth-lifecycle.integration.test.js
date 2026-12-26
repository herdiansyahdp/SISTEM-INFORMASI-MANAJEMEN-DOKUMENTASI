import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';

it('protects all sessions across password changes, resets, status changes and logout in MySQL', {
  skip: process.env.SIMDOK_AUTH_LIFECYCLE_DB_TEST !== '1',
}, async () => {
  let memberId;
  let userId;
  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'), 'Use an isolated local database ending in _test.');

    const login = (identifier, password) => request(app).post('/api/auth/login').send({ identifier, password });
    const get = (path, auth) => request(app).get(path).set('Authorization', auth);
    const change = (auth, currentPassword, newPassword) => request(app).patch('/api/auth/me/password')
      .set('Authorization', auth).send({ currentPassword, newPassword });
    function bearer(response, role) {
      assert.equal(response.status, 200);
      assert.equal(response.body.data.user.role, role);
      assert.equal('passwordHash' in response.body.data.user, false);
      assert.equal('sessionVersion' in response.body.data.user, false);
      return `Bearer ${response.body.data.accessToken}`;
    }
    function rejected(response, status, code) {
      assert.equal(response.status, status);
      assert.equal(response.body.error.code, code);
      assert.equal('data' in response.body, false);
    }

    const admin = bearer(await login(process.env.SIMDOK_ADMIN_USERNAME.trim(), process.env.SIMDOK_ADMIN_PASSWORD), 'ADMIN');
    const suffix = randomUUID();
    const username = `auth-${suffix}`;
    const temporary = randomUUID();
    const personal = randomUUID();
    const resetPassword = randomUUID();
    const finalPassword = randomUUID();
    const member = await prisma.member.create({ data: { fullName: `Auth Lifecycle ${suffix}`, division: 'FOTOGRAFI' } });
    memberId = member.id;
    const created = await request(app).post('/api/admin/accounts').set('Authorization', admin)
      .send({ memberId, username, email: `${username}@example.test`, password: temporary });
    assert.equal(created.status, 201);
    userId = created.body.data.id;
    assert.ok(userId);
    const patch = (body) => request(app).patch(`/api/admin/accounts/${userId}`).set('Authorization', admin).send(body);

    const first = bearer(await login(username, temporary), 'ANGGOTA');
    const sibling = bearer(await login(username, temporary), 'ANGGOTA');
    rejected(await get('/api/dashboard/me', first), 401, 'MUST_CHANGE_PASSWORD');
    rejected(await change(first, 'wrong-password', personal), 401, 'INVALID_CURRENT_PASSWORD');
    assert.equal((await get('/api/auth/me', first)).status, 200);
    assert.equal((await change(first, temporary, personal)).status, 200);
    assert.equal((await get('/api/auth/me', first)).body.data.mustChangePassword, false);
    assert.equal((await get('/api/dashboard/me', first)).status, 200);
    rejected(await get('/api/dashboard/me', sibling), 401, 'TOKEN_REVOKED');
    rejected(await get('/api/events', first), 403, 'FORBIDDEN');
    rejected(await login(username, temporary), 401, 'INVALID_CREDENTIALS');

    const other = bearer(await login(username, personal), 'ANGGOTA');
    assert.equal((await patch({ newPassword: resetPassword })).status, 200);
    rejected(await get('/api/auth/me', first), 401, 'TOKEN_REVOKED');
    rejected(await get('/api/auth/me', other), 401, 'TOKEN_REVOKED');
    rejected(await login(username, personal), 401, 'INVALID_CREDENTIALS');
    const reset = bearer(await login(username, resetPassword), 'ANGGOTA');
    rejected(await get('/api/dashboard/me', reset), 401, 'MUST_CHANGE_PASSWORD');
    assert.equal((await change(reset, resetPassword, finalPassword)).status, 200);
    assert.equal((await get('/api/dashboard/me', reset)).status, 200);
    rejected(await get('/api/auth/me', first), 401, 'TOKEN_REVOKED');

    const fresh = bearer(await login(username, finalPassword), 'ANGGOTA');
    assert.equal((await patch({ isActive: false })).status, 200);
    rejected(await get('/api/auth/me', fresh), 403, 'ACCOUNT_INACTIVE');
    rejected(await login(username, finalPassword), 403, 'ACCOUNT_INACTIVE');
    assert.equal((await patch({ isActive: true })).status, 200);
    rejected(await get('/api/auth/me', fresh), 401, 'TOKEN_REVOKED');
    rejected(await get('/api/auth/me', reset), 401, 'TOKEN_REVOKED');

    const active = bearer(await login(username, finalPassword), 'ANGGOTA');
    const state = await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
    const expired = jwt.sign({ sv: state.sessionVersion }, env.JWT_SECRET, {
      algorithm: 'HS256', subject: String(userId), jwtid: randomUUID(), expiresIn: -1,
    });
    rejected(await get('/api/auth/me', `Bearer ${expired}`), 401, 'INVALID_TOKEN');
    assert.equal((await request(app).post('/api/auth/logout').set('Authorization', active)).status, 200);
    rejected(await get('/api/auth/me', active), 401, 'TOKEN_REVOKED');
    const last = bearer(await login(username, finalPassword), 'ANGGOTA');
    assert.equal((await get('/api/dashboard/me', last)).status, 200);
  } finally {
    const errors = [];
    const attempt = async (fn) => { try { await fn(); } catch (error) { errors.push(error); } };
    if (userId) {
      await attempt(() => prisma.revokedToken.deleteMany({ where: { userId } }));
      await attempt(() => prisma.user.delete({ where: { id: userId } }));
    }
    if (memberId) await attempt(() => prisma.member.delete({ where: { id: memberId } }));
    await attempt(() => prisma.$disconnect());
    if (errors.length) throw new AggregateError(errors, 'Failed to clean up authentication lifecycle fixtures.');
  }
});
