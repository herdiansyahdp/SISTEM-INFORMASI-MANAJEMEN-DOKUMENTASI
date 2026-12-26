import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createAuthenticate } from '../src/middlewares/authenticate.js';

const secret = 'middleware-test-secret-with-at-least-thirty-two-bytes';
const safeUser = { id: 7, name: 'Member Test', username: 'member-test', email: 'member@example.test' };

function makeApp({ revokedJti = null, user = safeUser } = {}) {
  const database = {
    revokedToken: {
      findUnique: async ({ where }) => where.jti === revokedJti ? { id: 1 } : null,
    },
    user: {
      findUnique: async () => user,
    },
  };
  const app = express();
  app.get('/protected', createAuthenticate({ database, config: { JWT_SECRET: secret } }), (req, res) => {
    res.json({ user: req.user, auth: req.auth });
  });
  app.use((error, _req, res, _next) => res.status(error.status ?? 500).json({
    success: false,
    error: { code: error.code ?? 'INTERNAL_SERVER_ERROR', message: error.message },
  }));
  return app;
}

function tokenFor(claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({
    sub: '7',
    jti: '123e4567-e89b-42d3-a456-426614174000',
    ...claims,
  }, secret, { algorithm: 'HS256', expiresIn: '5m' });
}

describe('authenticate middleware', () => {
  it('accepts a valid token and attaches only safe user fields', async () => {
    const response = await request(makeApp())
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor()}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.user.id, safeUser.id);
    assert.equal('passwordHash' in response.body.user, false);
    assert.equal('password' in response.body.user, false);
    assert.ok(response.body.auth.jti);
    assert.ok(response.body.auth.expiresAt);
  });

  it('rejects a missing token', async () => {
    const response = await request(makeApp()).get('/protected');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('rejects an invalid signature', async () => {
    const invalid = jwt.sign({ sub: '7', jti: '123e4567-e89b-42d3-a456-426614174000' }, 'different-secret');
    const response = await request(makeApp()).get('/protected').set('Authorization', `Bearer ${invalid}`);
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_TOKEN');
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({
      sub: '7',
      jti: '123e4567-e89b-42d3-a456-426614174000',
      exp: Math.floor(Date.now() / 1000) - 10,
    }, secret, { algorithm: 'HS256' });
    const response = await request(makeApp()).get('/protected').set('Authorization', `Bearer ${expired}`);
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_TOKEN');
  });

  it('rejects a token with invalid claims', async () => {
    const invalidClaims = tokenFor({ sub: 'not-a-user-id' });
    const response = await request(makeApp()).get('/protected').set('Authorization', `Bearer ${invalidClaims}`);
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_TOKEN');
  });

  it('rejects JWT subjects outside the Prisma Int range and invalid session claims', async () => {
    for (const claims of [{ sub: '2147483648' }, { sv: 123 }, { sv: 'not-a-uuid' }]) {
      const response = await request(makeApp()).get('/protected').set('Authorization', `Bearer ${tokenFor(claims)}`);
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, 'INVALID_TOKEN');
    }
  });

  it('rejects an earlier generation but accepts the preserved password-change session', async () => {
    const sessionVersion = '123e4567-e89b-42d3-a456-426614174123';
    const keeper = '123e4567-e89b-42d3-a456-426614174000';
    const user = { ...safeUser, sessionVersion, sessionKeeperJti: keeper };
    const app = makeApp({ user });
    const accepted = await request(app).get('/protected').set('Authorization', `Bearer ${tokenFor()}`);
    assert.equal(accepted.status, 200);
    assert.equal('sessionVersion' in accepted.body.user, false);
    assert.equal('sessionKeeperJti' in accepted.body.user, false);
    const rejected = await request(app).get('/protected').set('Authorization', `Bearer ${tokenFor({ jti: '123e4567-e89b-42d3-a456-426614174001' })}`);
    assert.equal(rejected.status, 401);
    assert.equal(rejected.body.error.code, 'TOKEN_REVOKED');
    const fresh = await request(app).get('/protected').set('Authorization', `Bearer ${tokenFor({ sv: sessionVersion, jti: '123e4567-e89b-42d3-a456-426614174002' })}`);
    assert.equal(fresh.status, 200);
  });

  it('rejects a revoked token', async () => {
    const jti = '123e4567-e89b-42d3-a456-426614174000';
    const response = await request(makeApp({ revokedJti: jti }))
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor()}`);
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'TOKEN_REVOKED');
  });
});
