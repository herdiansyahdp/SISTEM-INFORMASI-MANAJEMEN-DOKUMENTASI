import { after, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';

const jti = randomUUID();

after(async () => {
  await prisma.revokedToken.deleteMany({ where: { jti } });
  await prisma.$disconnect();
});

it('stores a real token revocation and rejects reuse against the database', async () => {
  const username = process.env.SIMDOK_ADMIN_USERNAME?.trim();
  assert.ok(username, 'SIMDOK_ADMIN_USERNAME must be configured for the database integration test');

  const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  assert.ok(user, 'configured administrator must exist in the database');

  const token = jwt.sign({}, env.JWT_SECRET, {
    subject: String(user.id),
    jwtid: jti,
    expiresIn: '5m',
  });

  const logout = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(logout.status, 200);
  assert.equal(JSON.stringify(logout.body).includes(token), false);

  const revoked = await prisma.revokedToken.findUnique({
    where: { jti },
    select: { jti: true, userId: true, expiresAt: true },
  });
  assert.equal(revoked?.jti, jti);
  assert.equal(revoked?.userId, user.id);
  assert.ok(revoked?.expiresAt instanceof Date);

  const reuse = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(reuse.status, 401);
  assert.equal(reuse.body.error.code, 'TOKEN_REVOKED');
});
