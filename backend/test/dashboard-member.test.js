import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'dashboard-me-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };

let app;
let assignments;
let lastWhere;

beforeEach(() => {
  const now = Date.now();
  lastWhere = null;
  assignments = [
    {
      id: 1,
      eventId: 10,
      eventTaskId: 100,
      memberId: 5,
      status: 'MENUNGGU_KONFIRMASI',
      rejectionReason: null,
      confirmationDeadline: new Date(now + 3_600_000),
      createdAt: new Date(now - 10_000),
      updatedAt: new Date(now - 10_000),
      event: { id: 10, name: 'Event Mendatang', startTime: new Date(now + 7_200_000), endTime: new Date(now + 10_800_000) },
      eventTask: { id: 100, roleNote: 'Fotografer', status: 'BELUM_DIMULAI', service: { id: 1, name: 'FOTOGRAFI' } },
    },
    {
      id: 2,
      eventId: 11,
      eventTaskId: 101,
      memberId: 5,
      status: 'BERJALAN',
      rejectionReason: null,
      confirmationDeadline: null,
      createdAt: new Date(now - 20_000),
      updatedAt: new Date(now - 20_000),
      event: { id: 11, name: 'Event Berjalan', startTime: new Date(now - 1_800_000), endTime: new Date(now + 1_800_000) },
      eventTask: { id: 101, roleNote: null, status: 'BERJALAN', service: { id: 2, name: 'VIDEOGRAFI' } },
    },
    {
      id: 3,
      eventId: 12,
      eventTaskId: 102,
      memberId: 9,
      status: 'DITERIMA',
      rejectionReason: null,
      confirmationDeadline: null,
      createdAt: new Date(now - 20_000),
      updatedAt: new Date(now - 20_000),
      event: { id: 12, name: 'Event Orang Lain', startTime: new Date(now + 3_600_000), endTime: new Date(now + 7_200_000) },
      eventTask: { id: 102, roleNote: null, status: 'SIAP_DIKERJAKAN', service: { id: 1, name: 'FOTOGRAFI' } },
    },
  ];

  const prismaMock = {
    assignment: {
      findMany: async ({ where }) => {
        lastWhere = where;
        return assignments.filter((row) => row.memberId === where.memberId);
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
            memberId: null,
            mustChangePassword: false,
          };
        }
        if (where.id === 2) {
          return {
            id: 2,
            name: 'Anggota Lima',
            username: 'anggota5',
            email: 'anggota5@example.test',
            role: 'ANGGOTA',
            memberId: 5,
            mustChangePassword: false,
          };
        }
        return null;
      },
    },
  };

  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '2') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174123',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

describe('GET /api/dashboard/me', () => {
  it('requires authentication and forbids ADMIN with 403', async () => {
    const unauth = await request(app).get('/api/dashboard/me');
    const admin = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', authHeader('1'));

    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(admin.status, 403);
    assert.equal(admin.body.error.code, 'FORBIDDEN');
  });

  it('returns only logged-in member assignments and notification fallback', async () => {
    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', authHeader('2'));

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(lastWhere, { memberId: 5 });

    const { data } = response.body;
    assert.equal(data.pendingConfirmations.length, 1);
    assert.equal(data.pendingConfirmations[0].id, 1);
    assert.equal(data.activeAssignments.length, 1);
    assert.equal(data.activeAssignments[0].id, 2);
    assert.equal(data.upcomingAssignments.length, 2);
    assert.deepEqual(data.recentNotifications, []);
    assert.equal(data.unreadCount, 0);
  });

  it('uses the event schedule rather than workflow status for active assignments', async () => {
    const now = Date.now();
    assignments = [
      { ...assignments[0], id: 11, eventTaskId: null, eventTask: null, status: 'MENUNGGU_KONFIRMASI',
        event: { ...assignments[0].event, startTime: new Date(now - 60_000), endTime: new Date(now + 60_000) } },
      { ...assignments[0], id: 12, status: 'DITERIMA' },
      { ...assignments[1], id: 13, status: 'BERJALAN',
        event: { ...assignments[1].event, startTime: new Date(now - 120_000), endTime: new Date(now - 60_000) } },
      { ...assignments[1], id: 14, status: 'DIBATALKAN' },
      assignments[2],
    ];

    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', authHeader('2'));

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data.upcomingAssignments.map(({ id }) => id), [11, 12]);
    assert.deepEqual(response.body.data.activeAssignments.map(({ id }) => id), [11]);
    assert.equal(response.body.data.activeAssignments[0].eventTask, null);
  });

  it('handles member with no assignments cleanly', async () => {
    assignments = [];
    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', authHeader('2'));

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, {
      upcomingAssignments: [],
      pendingConfirmations: [],
      activeAssignments: [],
      recentNotifications: [],
      unreadCount: 0,
    });
  });
});
