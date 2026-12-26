import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'dashboard-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };

let app;
let state;

beforeEach(() => {
  const now = Date.now();
  state = {
    upcomingEventsCount: 2,
    activeAssignmentsCount: 3,
    pendingConfirmationsCount: 1,
    rejectedAssignmentsCount: 1,
    openTasks: [
      {
        id: 1,
        eventId: 10,
        serviceId: 1,
        requiredMemberCount: 2,
        roleNote: 'Fotografer',
        staffingDeadline: new Date(now - 3_600_000),
        status: 'BELUM_DIMULAI',
        event: { id: 10, name: 'Event A', startTime: new Date(now + 3_600_000), endTime: new Date(now + 7_200_000) },
        service: { id: 1, name: 'FOTOGRAFI' },
        assignments: [{ id: 101, status: 'DITOLAK' }],
      },
      {
        id: 2,
        eventId: 10,
        serviceId: 2,
        requiredMemberCount: 1,
        roleNote: null,
        staffingDeadline: null,
        status: 'BELUM_DIMULAI',
        event: { id: 10, name: 'Event A', startTime: new Date(now + 3_600_000), endTime: new Date(now + 7_200_000) },
        service: { id: 2, name: 'VIDEOGRAFI' },
        assignments: [],
      },
    ],
    members: [
      {
        id: 1,
        assignments: [{ event: { startTime: new Date(now - 60_000), endTime: new Date(now + 60_000) } }],
      },
      {
        id: 2,
        assignments: [{ event: { startTime: new Date(now + 3_600_000), endTime: new Date(now + 7_200_000) } }],
      },
      {
        id: 3,
        assignments: [],
      },
    ],
    equipmentRows: [
      {
        id: 1,
        name: 'Drone DJI',
        description: null,
        totalQuantity: 2,
        events: [
          {
            quantity: 2,
            event: { startTime: new Date(now + 3_600_000), endTime: new Date(now + 7_200_000) },
          },
        ],
      },
      {
        id: 2,
        name: 'Kamera Sony',
        description: null,
        totalQuantity: 5,
        events: [],
      },
    ],
  };

  const prismaMock = {
    event: { count: async () => state.upcomingEventsCount },
    assignment: {
      count: async ({ where }) => {
        if (where?.event?.is) {
          assert.deepEqual(where.status.notIn, ['DITOLAK', 'DIBATALKAN', 'SELESAI']);
          assert.ok(where.event.is.startTime.lte instanceof Date);
          assert.equal(where.event.is.startTime.lte, where.event.is.endTime.gt);
          return state.activeAssignmentsCount;
        }
        if (where?.status === 'MENUNGGU_KONFIRMASI') return state.pendingConfirmationsCount;
        if (where?.status === 'DITOLAK') return state.rejectedAssignmentsCount;
        return 0;
      },
    },
    eventTask: { findMany: async () => state.openTasks },
    member: { findMany: async () => state.members },
    equipment: { findMany: async () => state.equipmentRows },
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
    jwtid: '123e4567-e89b-42d3-a456-426614174999',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

describe('GET /api/dashboard/admin', () => {
  it('requires authentication and forbids ANGGOTA with 403', async () => {
    const unauth = await request(app).get('/api/dashboard/admin');
    const member = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', authHeader('2'));

    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(member.status, 403);
    assert.equal(member.body.error.code, 'FORBIDDEN');
  });

  it('returns computed admin dashboard metrics', async () => {
    const response = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', authHeader('1'));

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    const { data } = response.body;
    assert.equal(data.upcomingEventsCount, 2);
    assert.equal(data.activeAssignmentsCount, 3);
    assert.equal(data.pendingConfirmationsCount, 1);
    assert.equal(data.rejectedAssignmentsCount, 1);
    assert.equal(data.tasksNeedingReplacementCount, 1);
    assert.equal(data.tasksUnassignedCount, 1);
    assert.equal(data.tasksUnderstaffedCount, 2);
    assert.equal(data.overdueStaffingCount, 1);
    assert.equal(data.tasksNeedingReplacement.length, 1);
    assert.equal(data.tasksNeedingReplacement[0].staffingStatus, 'KURANG_PERSONEL');
    assert.deepEqual(data.membersByStatus, { BERTUGAS: 1, AKAN_BERTUGAS: 1, KOSONG: 1 });
    assert.equal(data.lowStockEquipment.length, 1);
    assert.equal(data.lowStockEquipment[0].name, 'Drone DJI');
    assert.equal(data.lowStockEquipment[0].availableQuantity, 0);
  });

  it('handles empty database state cleanly', async () => {
    state.upcomingEventsCount = 0;
    state.activeAssignmentsCount = 0;
    state.pendingConfirmationsCount = 0;
    state.rejectedAssignmentsCount = 0;
    state.openTasks = [];
    state.members = [];
    state.equipmentRows = [];

    const response = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', authHeader('1'));

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, {
      upcomingEventsCount: 0,
      activeAssignmentsCount: 0,
      pendingConfirmationsCount: 0,
      rejectedAssignmentsCount: 0,
      tasksNeedingReplacementCount: 0,
      tasksUnassignedCount: 0,
      tasksUnderstaffedCount: 0,
      overdueStaffingCount: 0,
      tasksNeedingReplacement: [],
      membersByStatus: { BERTUGAS: 0, AKAN_BERTUGAS: 0, KOSONG: 0 },
      lowStockEquipment: [],
    });
  });
});
