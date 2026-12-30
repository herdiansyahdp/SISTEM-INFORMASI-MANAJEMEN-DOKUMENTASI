import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'logout-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };
let app;
let revokedTokens;
let upsertCalls;

before(async () => {
  const passwordHash = await bcrypt.hash('logout-test-password', 4);
  const user = {
    id: 12,
    name: 'Admin Test',
    username: 'logout-admin',
    email: 'logout-admin@example.test',
    passwordHash,
  };
  revokedTokens = new Map();
  upsertCalls = 0;

  const prismaMock = {
    user: {
      findFirst: async () => user,
      findUnique: async ({ where }) => where.id === user.id
        ? { id: user.id, name: user.name, username: user.username, email: user.email }
        : null,
    },
    revokedToken: {
      findUnique: async ({ where }) => revokedTokens.get(where.jti) ?? null,
      upsert: async ({ where, create }) => {
        upsertCalls += 1;
        if (!revokedTokens.has(where.jti)) revokedTokens.set(where.jti, { id: upsertCalls, ...create });
        return revokedTokens.get(where.jti);
      },
    },
  };
  app = createApp({ prismaClient: prismaMock, config });
});

describe('POST /api/auth/logout', () => {
  it('revokes a valid token without returning it or user secrets', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'logout-admin', password: 'logout-test-password' });
    assert.equal(login.status, 200);
    const token = login.body.data.accessToken;
    const claims = jwt.verify(token, secret);

    const response = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(typeof response.body.data.message, 'string');
    assert.equal(JSON.stringify(response.body).includes(token), false);
    assert.equal('passwordHash' in response.body, false);
    assert.equal(revokedTokens.size, 1);
    assert.equal(revokedTokens.get(claims.jti).userId, 12);
    assert.equal(revokedTokens.get(claims.jti).expiresAt.getTime(), claims.exp * 1000);

    const repeat = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(repeat.status, 401);
    assert.equal(repeat.body.error.code, 'TOKEN_REVOKED');
    assert.equal(revokedTokens.size, 1);
    assert.equal(upsertCalls, 1);
  });

  it('requires authentication', async () => {
    const response = await request(app).post('/api/auth/logout');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });
});
