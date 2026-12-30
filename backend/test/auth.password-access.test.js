
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'password-access-test-secret-with-at-least-thirty-two-bytes';
const config = {
  JWT_SECRET: secret,
  JWT_EXPIRES_IN: '10m',
};

const userId = 55;
let app;
let user;
let token;

function authHeader() {
  return `Bearer ${token}`;
}

beforeEach(async () => {
  user = {
    id: userId,
    name: 'Member Test',
    username: 'member-test',
    email: 'member@example.test',
    role: 'ANGGOTA',
    memberId: 21,
    isActive: true,
    mustChangePassword: true,
    passwordHash: await bcrypt.hash('temporary-password', 4),
  };

  token = jwt.sign({}, secret, {
    subject: String(userId),
    jwtid: '123e4567-e89b-42d3-a456-426614174555',
    expiresIn: '10m',
  });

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
        if (where.id !== userId || where.passwordHash !== user.passwordHash
          || where.sessionVersion !== (user.sessionVersion ?? null) || where.isActive !== user.isActive) {
          throw Object.assign(new Error('Record not found'), {
            code: 'P2025',
          });
        }

        Object.assign(user, data);

        return { id: user.id };
      },
    },

    assignment: { findMany: async () => [] },
  };

  app = createApp({
    prismaClient: prismaMock,
    config,
  });
});

describe('forced password change integration', () => {
  it('blocks business and admin endpoints before password change', async () => {
    const endpoints = [
      '/api/dashboard/me',
      '/api/events',
      '/api/members',
      '/api/assignments',
      '/api/admin/accounts',
    ];

    for (const endpoint of endpoints) {
      const response = await request(app)
        .get(endpoint)
        .set('Authorization', authHeader());

      assert.equal(response.status, 401, endpoint);
      assert.equal(
        response.body.error.code,
        'MUST_CHANGE_PASSWORD',
        endpoint,
      );
    }
  });

  it('allows the user to view their profile before password change', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(response.body.data.mustChangePassword, true);
  });

  it('allows logout before password change', async () => {
    const response = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  it('allows the same token to access business endpoints after password change', async () => {
    const originalToken = token;

    const passwordResponse = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', authHeader())
      .send({
        currentPassword: 'temporary-password',
        newPassword: 'new-password-456',
      });

    assert.equal(passwordResponse.status, 200);
    assert.equal(user.mustChangePassword, false);

    // Pastikan token yang digunakan tetap sama.
    assert.equal(token, originalToken);

    const profileResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${originalToken}`);

    assert.equal(profileResponse.status, 200);
    assert.equal(profileResponse.body.data.mustChangePassword, false);

    const businessResponse = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', `Bearer ${originalToken}`);

    assert.equal(businessResponse.status, 200);
    assert.equal(businessResponse.body.success, true);
    assert.deepEqual(businessResponse.body.data.upcomingAssignments, []);
    const otherToken = jwt.sign({}, secret, {
      subject: String(userId), jwtid: '123e4567-e89b-42d3-a456-426614174556', expiresIn: '5m',
    });
    const other = await request(app).get('/api/dashboard/me').set('Authorization', `Bearer ${otherToken}`);
    assert.equal(other.status, 401);
    assert.equal(other.body.error.code, 'TOKEN_REVOKED');
  });

  it('allows a user whose password change requirement is already cleared', async () => {
    user.mustChangePassword = false;

    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });
});
