import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'assignment-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };
const memberRows = [
  { id: 1, fullName: 'Member One', division: 'FOTOGRAFI' },
  { id: 2, fullName: 'Member Two', division: 'VIDEOGRAFI' },
];
const eventRows = [
  { id: 11, name: 'Event Main', startTime: new Date('2027-01-01T10:00:00.000Z'), endTime: new Date('2027-01-01T12:00:00.000Z') },
  { id: 12, name: 'Event Adjacent', startTime: new Date('2027-01-01T12:00:00.000Z'), endTime: new Date('2027-01-01T14:00:00.000Z') },
  { id: 13, name: 'Event Overlap Later', startTime: new Date('2027-01-01T11:00:00.000Z'), endTime: new Date('2027-01-01T13:00:00.000Z') },
  { id: 14, name: 'Event Overlap Earlier', startTime: new Date('2027-01-01T09:00:00.000Z'), endTime: new Date('2027-01-01T11:00:00.000Z') },
];
let assignments;
let app;
let nextAssignmentId;
let transactionError;
let createError;
let lastTransactionOptions;

function assignmentResponse(row) {
  const member = memberRows.find(({ id }) => id === row.memberId);
  const event = eventRows.find(({ id }) => id === row.eventId);
  return {
    ...row,
    member,
    event,
  };
}

function resetAssignments(rows = []) {
  assignments = rows.map((row) => ({
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    ...row,
  }));
}

beforeEach(() => {
  resetAssignments();
  nextAssignmentId = 200;
  transactionError = null;
  createError = null;
  lastTransactionOptions = null;

  const prismaMock = {
    assignment: {
      findMany: async ({ skip, take, orderBy }) => [...assignments]
        .sort((left, right) => right.createdAt - left.createdAt || right.id - left.id)
        .slice(skip, skip + take)
        .map(assignmentResponse),
      count: async () => assignments.length,
      findUnique: async ({ where }) => {
        const row = where.id !== undefined
          ? assignments.find((assignment) => assignment.id === where.id)
          : assignments.find((assignment) => assignment.eventId === where.eventId_memberId.eventId
            && assignment.memberId === where.eventId_memberId.memberId);
        return row ? assignmentResponse(row) : null;
      },
      findFirst: async ({ where }) => {
        const row = assignments.find((assignment) => {
          if (assignment.memberId !== where.memberId) return false;
          if (where.id?.not === assignment.id) return false;
          const event = eventRows.find(({ id }) => id === assignment.eventId);
          return event.startTime < where.event.is.startTime.lt
            && event.endTime > where.event.is.endTime.gt;
        });
        return row ? { id: row.id, eventId: row.eventId } : null;
      },
      create: async ({ data }) => {
        if (createError) throw createError;
        if (assignments.some((item) => item.memberId === data.memberId && item.eventId === data.eventId)) {
          throw Object.assign(new Error('unique constraint'), { code: 'P2002' });
        }
        const row = { id: nextAssignmentId++, ...data, createdAt: new Date(), updatedAt: new Date() };
        assignments.push(row);
        return assignmentResponse(row);
      },
      update: async ({ where, data }) => {
        const row = assignments.find((assignment) => assignment.id === where.id);
        if (!row) throw Object.assign(new Error('record not found'), { code: 'P2025' });
        Object.assign(row, data, { updatedAt: new Date() });
        return assignmentResponse(row);
      },
      delete: async ({ where }) => {
        const index = assignments.findIndex((assignment) => assignment.id === where.id);
        if (index < 0) throw Object.assign(new Error('record not found'), { code: 'P2025' });
        if (assignments[index].hasHistory) throw Object.assign(new Error('foreign key'), { code: 'P2003' });
        return assignments.splice(index, 1)[0];
      },
    },
    member: {
      findMany: async () => memberRows,
    },
    event: {
      findMany: async () => eventRows,
    },
    revokedToken: { findUnique: async () => null },
    user: {
      findUnique: async ({ where }) => {
        if (where.id === 99) {
          return {
            id: 99,
            name: 'Assignment Admin',
            username: 'assignment-admin',
            email: 'assignment@example.test',
            role: 'ADMIN',
          };
        }
        if (where.id === 100) {
          return {
            id: 100,
            name: 'Assignment Member',
            username: 'assignment-member',
            email: 'assignment-member@example.test',
            role: 'ANGGOTA',
            memberId: 1,
          };
        }
        return null;
      },
    },
  };
  prismaMock.$queryRaw = async (query) => {
    const sql = query.sql ?? query.text;
    const [id] = query.values;
    if (sql.includes('FROM members')) {
      return memberRows.some((member) => member.id === id) ? [{ id }] : [];
    }
    if (sql.includes('FROM events')) {
      const event = eventRows.find((item) => item.id === id);
      return event ? [{ id, startTime: event.startTime, endTime: event.endTime }] : [];
    }
    if (sql.includes('FROM assignments')) {
      const assignment = assignments.find((item) => item.id === id);
      return assignment ? [{ id, memberId: assignment.memberId }] : [];
    }
    throw new Error(`Unexpected raw query: ${sql}`);
  };
  prismaMock.$transaction = async (callback, options) => {
    lastTransactionOptions = options;
    if (transactionError) throw transactionError;
    return callback(prismaMock);
  };
  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '99') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174222',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

function getWithAuth(path) {
  return request(app)
    .get(path)
    .set('Authorization', authHeader());
}

function body(overrides = {}) {
  return { memberId: 1, eventId: 11, ...overrides };
}

describe('/api/assignments', () => {
  it('requires authentication for list and detail assignments', async () => {
    for (const path of ['/api/assignments', '/api/assignments/100']) {
      const response = await request(app).get(path);
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
    }
  });

  it('lists assignments with pagination and related Member/Event data', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const response = await getWithAuth('/api/assignments');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.items[0].member.fullName, 'Member One');
    assert.equal(response.body.data.items[0].event.name, 'Event Main');
    assert.deepEqual(response.body.data.pagination, { page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('validates pagination and assignment IDs', async () => {
    const invalidPage = await getWithAuth('/api/assignments?limit=101');
    const invalidId = await getWithAuth('/api/assignments/2147483648');

    assert.equal(invalidPage.status, 400);
    assert.equal(invalidId.status, 400);
    assert.equal(invalidId.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns assignment details or 404 when absent', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const found = await getWithAuth('/api/assignments/100');
    const missing = await getWithAuth('/api/assignments/999');

    assert.equal(found.status, 200);
    assert.equal(found.body.data.id, 100);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'ASSIGNMENT_NOT_FOUND');
  });

  it('creates an assignment using schedule data from its Event', async () => {
    const response = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body());

    assert.equal(response.status, 201);
    assert.equal(response.body.data.event.startTime, eventRows[0].startTime.toISOString());
    assert.equal('status' in response.body.data.member, false);
    assert.equal(lastTransactionOptions.isolationLevel, 'ReadCommitted');
  });

  it('validates body IDs and reports missing Member/Event references', async () => {
    const invalid = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body({ eventId: 2_147_483_648 }));
    const memberMissing = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body({ memberId: 99 }));
    const eventMissing = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body({ eventId: 99 }));

    assert.equal(invalid.status, 400);
    assert.equal(memberMissing.status, 404);
    assert.equal(memberMissing.body.error.code, 'MEMBER_NOT_FOUND');
    assert.equal(eventMissing.status, 404);
    assert.equal(eventMissing.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('rejects a duplicate Member/Event pair with 409', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const response = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body());

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'ASSIGNMENT_ALREADY_EXISTS');
  });

  it('rejects overlapping intervals from either side', async () => {
    const laterOverlap = async () => {
      resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
      return request(app)
        .post('/api/assignments')
        .set('Authorization', authHeader())
        .send(body({ eventId: 13 }));
    };
    const earlierOverlap = async () => {
      resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
      return request(app)
        .post('/api/assignments')
        .set('Authorization', authHeader())
        .send(body({ eventId: 14 }));
    };
    const later = await laterOverlap();
    const earlier = await earlierOverlap();

    assert.equal(later.status, 409);
    assert.equal(earlier.status, 409);
    assert.equal(later.body.error.code, 'ASSIGNMENT_SCHEDULE_CONFLICT');
    assert.equal(earlier.body.error.code, 'ASSIGNMENT_SCHEDULE_CONFLICT');
  });

  it('accepts adjacent intervals that share only a boundary', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const response = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body({ eventId: 12 }));

    assert.equal(response.status, 201);
  });

  it('updates while excluding the current Assignment from overlap checks', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const response = await request(app)
      .put('/api/assignments/100')
      .set('Authorization', authHeader())
      .send(body({ eventId: 13 }));

    assert.equal(response.status, 200);
    assert.equal(response.body.data.eventId, 13);
    assert.equal(assignments.length, 1);
    assert.equal(lastTransactionOptions.isolationLevel, 'ReadCommitted');
  });

  it('rejects an update that overlaps another Assignment', async () => {
    resetAssignments([
      { id: 100, memberId: 1, eventId: 12 },
      { id: 101, memberId: 1, eventId: 11 },
    ]);
    const response = await request(app)
      .put('/api/assignments/101')
      .set('Authorization', authHeader())
      .send(body({ eventId: 13 }));

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'ASSIGNMENT_SCHEDULE_CONFLICT');
  });

  it('maps Prisma P2002 and P2034 to HTTP 409', async () => {
    createError = Object.assign(new Error('unique'), { code: 'P2002' });
    const duplicateRace = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body());
    createError = null;
    transactionError = Object.assign(new Error('serialization failure'), { code: 'P2034' });
    const serializationFailure = await request(app)
      .post('/api/assignments')
      .set('Authorization', authHeader())
      .send(body());

    assert.equal(duplicateRace.status, 409);
    assert.equal(duplicateRace.body.error.code, 'ASSIGNMENT_ALREADY_EXISTS');
    assert.equal(serializationFailure.status, 409);
    assert.equal(serializationFailure.body.error.code, 'ASSIGNMENT_CONCURRENT_MODIFICATION');
  });

  it('deletes an Assignment and returns 404 when it is absent', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }]);
    const deleted = await request(app)
      .delete('/api/assignments/100')
      .set('Authorization', authHeader());
    const missing = await request(app)
      .delete('/api/assignments/100')
      .set('Authorization', authHeader());

    assert.equal(deleted.status, 200);
    assert.equal(assignments.length, 0);
    assert.equal(missing.status, 404);
  });

  it('returns 409 and preserves an assignment referenced by status history', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11, hasHistory: true }]);
    const response = await request(app).delete('/api/assignments/100').set('Authorization', authHeader());
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'ASSIGNMENT_HAS_HISTORY');
    assert.equal(assignments.length, 1);
  });

  it('requires authentication for all write endpoints', async () => {
    const create = await request(app).post('/api/assignments').send(body());
    const update = await request(app).put('/api/assignments/1').send(body());
    const remove = await request(app).delete('/api/assignments/1');

    assert.equal(create.status, 401);
    assert.equal(update.status, 401);
    assert.equal(remove.status, 401);
  });

  it('forbids ANGGOTA from listing assignments or reading any global detail', async () => {
    resetAssignments([{ id: 100, memberId: 1, eventId: 11 }, { id: 101, memberId: 2, eventId: 12 }]);
    const memberAuth = authHeader('100');
    for (const path of ['/api/assignments', '/api/assignments/100', '/api/assignments/101', '/api/assignments/999']) {
      const response = await request(app).get(path).set('Authorization', memberAuth);
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, 'FORBIDDEN');
      assert.equal('data' in response.body, false);
    }
  });

  it('forbids ANGGOTA from mutating assignments with 403', async () => {
    const memberAuth = authHeader('100');
    const create = await request(app).post('/api/assignments').set('Authorization', memberAuth).send(body());
    const update = await request(app).put('/api/assignments/1').set('Authorization', memberAuth).send(body());
    const remove = await request(app).delete('/api/assignments/1').set('Authorization', memberAuth);

    assert.equal(create.status, 403);
    assert.equal(create.body.error.code, 'FORBIDDEN');
    assert.equal(update.status, 403);
    assert.equal(update.body.error.code, 'FORBIDDEN');
    assert.equal(remove.status, 403);
    assert.equal(remove.body.error.code, 'FORBIDDEN');
  });
});
