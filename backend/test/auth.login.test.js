import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'test-only-secret-with-at-least-thirty-two-bytes';
let app;

before(async () => {
  const passwordHash = await bcrypt.hash('valid-password', 4);

  const user = {
    id: 42,
    name: 'SIMDOK Admin',
    username: 'admin-test',
    email: 'admin-test@example.test',
    passwordHash,
    isActive: true,
  };

  const inactiveUser = {
    id: 43,
    name: 'SIMDOK Inactive',
    username: 'inactive-test',
    email: 'inactive-test@example.test',
    passwordHash,
    isActive: false,
  };

  const users = [user, inactiveUser];

  const prismaMock = {
    user: {
      findFirst: async ({ where }) => {
        const identifier = where.OR[0].username;

        return (
          users.find(
            (account) =>
              identifier === account.username ||
              identifier === account.email,
          ) ?? null
        );
      },
    },
  };

  app = createApp({
    prismaClient: prismaMock,
    config: { JWT_SECRET: secret, JWT_EXPIRES_IN: '15m' },
  });
});

describe('POST /api/auth/login', () => {
  it('authenticates an active user and returns a signed token with safe user fields', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin-test', password: 'valid-password' });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.id, 42);
    assert.equal(response.body.data.user.username, 'admin-test');
    assert.equal(response.body.data.tokenType, 'Bearer');
    assert.equal(response.body.data.expiresIn, '15m');
    assert.equal('passwordHash' in response.body.data.user, false);
    assert.equal('password' in response.body.data.user, false);

    const payload = jwt.verify(response.body.data.accessToken, secret);
    assert.equal(payload.sub, '42');
    assert.ok(payload.jti);
    assert.equal(payload.sv, null);
    assert.equal('sessionVersion' in response.body.data.user, false);
  });

  it('accepts email as the login identifier', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin-test@example.test', password: 'valid-password' });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.email, 'admin-test@example.test');
  });

  it('rejects login from an inactive account', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'inactive-test', password: 'valid-password' });

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, 'ACCOUNT_INACTIVE');
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', async () => {
    const response = await request(app).post('/api/auth/login').send({ identifier: 'admin-test', password: 'é'.repeat(37) });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('rejects an incorrect password with a generic credentials error', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin-test', password: 'wrong-password' });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects an unknown account with the same generic credentials error', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'missing-user', password: 'valid-password' });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
  });
});
