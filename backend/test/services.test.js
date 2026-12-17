import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'service-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };
const services = [
  { id: 1, name: 'FOTOGRAFI' },
  { id: 2, name: 'VIDEOGRAFI' },
  { id: 3, name: 'BROADCAST' },
  { id: 4, name: 'DRONE' },
  { id: 5, name: 'LED' },
];

let app;
let lastFindManyArgs;

beforeEach(() => {
  lastFindManyArgs = null;
  const prismaMock = {
    service: {
      findMany: async (args) => {
        lastFindManyArgs = args;
        return services;
      },
    },
    revokedToken: { findUnique: async () => null },
    user: {
      findUnique: async ({ where }) => {
        if (where.id === 1) {
          return {
            id: 1,
            name: 'Admin',
            username: 'admin',
            email: 'admin@example.test',
            role: 'ADMIN',
            mustChangePassword: false,
          };
        }
        if (where.id === 2) {
          return {
            id: 2,
            name: 'Anggota',
            username: 'anggota',
            email: 'anggota@example.test',
            role: 'ANGGOTA',
            mustChangePassword: false,
          };
        }
        return null;
      },
    },
  };

  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '1') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174555',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

describe('GET /api/services', () => {
  it('requires authentication', async () => {
    const response = await request(app).get('/api/services');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('returns ordered service catalog for authenticated users', async () => {
    const adminResponse = await request(app)
      .get('/api/services')
      .set('Authorization', authHeader('1'));
    const memberResponse = await request(app)
      .get('/api/services')
      .set('Authorization', authHeader('2'));

    assert.equal(adminResponse.status, 200);
    assert.equal(adminResponse.body.success, true);
    assert.deepEqual(adminResponse.body.data.items, services);
    assert.deepEqual(lastFindManyArgs, {
      orderBy: { id: 'asc' },
      select: { id: true, name: true },
    });
    assert.equal(memberResponse.status, 200);
    assert.deepEqual(memberResponse.body.data.items, services);
  });
});
