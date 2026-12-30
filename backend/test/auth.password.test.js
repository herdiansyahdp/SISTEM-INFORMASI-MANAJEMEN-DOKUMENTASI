
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'password-test-secret-with-at-least-thirty-two-bytes';
const config = {
  JWT_SECRET: secret,
  JWT_EXPIRES_IN: '10m',
};

const userId = 55;
let app;
let user;
let passwordUpdateData;
let concurrentReset;

function authHeader() {
  const token = jwt.sign({}, secret, {
    subject: String(userId),
    jwtid: '123e4567-e89b-42d3-a456-426614174555',
    expiresIn: '5m',
  });

  return `Bearer ${token}`;
}

beforeEach(async () => {
  const passwordHash = await bcrypt.hash('temporary-password', 4);

  user = {
    id: userId,
    name: 'Member Test',
    username: 'member-test',
    email: 'member@example.test',
    role: 'ANGGOTA',
    memberId: 21,
    isActive: true,
    mustChangePassword: true,
    passwordHash,
  };

  passwordUpdateData = null;
  concurrentReset = false;

  const prismaMock = {
    revokedToken: {
      findUnique: async () => null,
      upsert: async () => ({ id: 1 }),
    },

    user: {
      findUnique: async ({ where, select }) => {
        if (where.id !== userId) return null;

        if (select?.passwordHash) {
          return {
            id: user.id,
            passwordHash: user.passwordHash,
          };
        }

        return {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          memberId: user.memberId,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          sessionVersion: user.sessionVersion ?? null,
          sessionKeeperJti: user.sessionKeeperJti ?? null,
        };
      },

      update: async ({ where, data }) => {
        if (concurrentReset) {
          user.passwordHash = 'concurrent-reset-hash';
          user.sessionVersion = '123e4567-e89b-42d3-a456-426614174999';
          user.mustChangePassword = true;
        }
        if (where.id !== userId || where.passwordHash !== user.passwordHash
          || where.sessionVersion !== (user.sessionVersion ?? null) || where.isActive !== user.isActive) {
          throw Object.assign(new Error('Record not found'), {
            code: 'P2025',
          });
        }

        passwordUpdateData = { ...data };
        Object.assign(user, data);

        return { id: user.id };
      },
    },
  };

  app = createApp({
    prismaClient: prismaMock,
    config,
  });
});

describe('/api/auth/me', () => {
  it('returns the authenticated user without password secrets', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    assert.deepEqual(response.body.data, {
      id: userId,
      name: 'Member Test',
      username: 'member-test',
      email: 'member@example.test',
      role: 'ANGGOTA',
      memberId: 21,
      mustChangePassword: true,
    });

    assert.equal('password' in response.body.data, false);
    assert.equal('passwordHash' in response.body.data, false);
  });

  it('requires authentication', async () => {
    const response = await request(app).get('/api/auth/me');

    assert.equal(response.status, 401);
    assert.equal(
      response.body.error.code,
      'AUTHENTICATION_REQUIRED',
    );
  });
});

describe('PATCH /api/auth/me/password', () => {
  it('changes the password and clears mustChangePassword', async () => {
    const response = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'new-password-456',
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(
      response.body.data.message,
      'Password berhasil diubah.',
    );

    assert.equal(
      await bcrypt.compare('new-password-456', user.passwordHash),
      true,
    );

    assert.equal(user.mustChangePassword, false);
    assert.equal(passwordUpdateData.mustChangePassword, false);
    assert.ok(passwordUpdateData.passwordHash);
    assert.ok(passwordUpdateData.sessionVersion);
    assert.equal(passwordUpdateData.sessionKeeperJti, '123e4567-e89b-42d3-a456-426614174555');
    assert.notEqual(passwordUpdateData.passwordHash, 'new-password-456');

    assert.equal('password' in response.body.data, false);
    assert.equal('passwordHash' in response.body.data, false);
  });

  it('does not overwrite a concurrent administrator password reset', async () => {
    concurrentReset = true;
    const response = await request(app).patch('/api/auth/me/password').set('Authorization', authHeader())
      .send({ currentPassword: 'temporary-password', newPassword: 'new-password-456' });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'TOKEN_REVOKED');
    assert.equal(user.passwordHash, 'concurrent-reset-hash');
    assert.equal(user.mustChangePassword, true);
    assert.equal(passwordUpdateData, null);
  });

  it('rejects an incorrect current password', async () => {
    const originalHash = user.passwordHash;

    const response = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'incorrect-password',
        newPassword: 'new-password-456',
      });

    assert.equal(response.status, 401);
    assert.equal(
      response.body.error.code,
      'INVALID_CURRENT_PASSWORD',
    );

    assert.equal(user.passwordHash, originalHash);
    assert.equal(user.mustChangePassword, true);
    assert.equal(passwordUpdateData, null);
  });

  it('rejects a new password shorter than eight characters', async () => {
    const response = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'short',
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.equal(passwordUpdateData, null);
  });

  it('rejects a new password exceeding 72 UTF-8 bytes', async () => {
    const response = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'é'.repeat(37),
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.equal(passwordUpdateData, null);
  });

  it('rejects unknown request fields', async () => {
    const response = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'new-password-456',
        role: 'ADMIN',
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.equal(passwordUpdateData, null);
  });

  it('requires authentication', async () => {
    const response = await request(app)
      .patch('/api/auth/me/password')
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'new-password-456',
      });

    assert.equal(response.status, 401);
    assert.equal(
      response.body.error.code,
      'AUTHENTICATION_REQUIRED',
    );
    assert.equal(passwordUpdateData, null);
  });
});
