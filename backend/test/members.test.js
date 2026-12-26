import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'member-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };
let app;
let members;
let nextMemberId;
let deletedMemberId;
let deleteError;
let transactionError;
let lastTransactionOptions;
let lastFindManyArgs;

function makeMember(id, fullName, division, eventOffsets = []) {
  const base = Date.now();
  return {
    id,
    fullName,
    division,
    createdAt: new Date(base - 10_000),
    updatedAt: new Date(base - 10_000),
    assignments: eventOffsets.map(([startOffset, endOffset]) => ({
      event: {
        startTime: new Date(base + startOffset),
        endTime: new Date(base + endOffset),
      },
    })),
  };
}

function selectedMember(member, select) {
  if (!member) return null;
  if (select?._count) {
    return { id: member.id, _count: { assignments: member.assignments.length }, user: member.user ?? null };
  }
  const cutoff = select?.assignments?.where?.event?.is?.endTime?.gt;
  return {
    ...member,
    assignments: cutoff
      ? member.assignments.filter(({ event }) => event.endTime > cutoff)
      : member.assignments,
  };
}

beforeEach(() => {
  members = [
    makeMember(1, 'Active Member', 'FOTOGRAFI', [[-60_000, 60_000]]),
    makeMember(2, 'Upcoming Member', 'VIDEOGRAFI', [[3_600_000, 7_200_000]]),
    makeMember(3, 'Completed Member', 'BROADCAST', [[-7_200_000, -3_600_000]]),
    makeMember(4, 'Active And Upcoming', 'DRONE', [
      [-60_000, 60_000],
      [3_600_000, 7_200_000],
    ]),
    makeMember(5, 'Unassigned Member', 'LED'),
  ];
  nextMemberId = 6;
  deletedMemberId = null;
  deleteError = null;
  transactionError = null;
  lastTransactionOptions = null;
  lastFindManyArgs = null;

  const prismaMock = {
    member: {
      findMany: async (args) => {
        lastFindManyArgs = args;
        const sorted = [...members].sort((left, right) => left.fullName.localeCompare(right.fullName)
          || left.id - right.id);
        return sorted.slice(args.skip, args.skip + args.take)
          .map((member) => selectedMember(member, args.select));
      },
      count: async () => members.length,
      findUnique: async ({ where, select }) => selectedMember(
        members.find(({ id }) => id === where.id),
        select,
      ),
      create: async ({ data, select }) => {
        const member = makeMember(nextMemberId++, data.fullName, data.division);
        members.push(member);
        return selectedMember(member, select);
      },
      update: async ({ where, data, select }) => {
        const member = members.find(({ id }) => id === where.id);
        if (!member) throw Object.assign(new Error('record not found'), { code: 'P2025' });
        Object.assign(member, data, { updatedAt: new Date() });
        return selectedMember(member, select);
      },
      delete: async ({ where }) => {
        if (deleteError) throw deleteError;
        const index = members.findIndex(({ id }) => id === where.id);
        if (index < 0) throw Object.assign(new Error('record not found'), { code: 'P2025' });
        deletedMemberId = where.id;
        return members.splice(index, 1)[0];
      },
    },
    revokedToken: { findUnique: async () => null },
    user: {
      findUnique: async ({ where }) => {
        if (where.id === 99) {
          return {
            id: 99,
            name: 'Member Admin',
            username: 'member-admin',
            email: 'member@example.test',
            role: 'ADMIN',
          };
        }
        if (where.id === 100) {
          return {
            id: 100,
            name: 'Regular Member',
            username: 'regular-member',
            email: 'regular-member@example.test',
            role: 'ANGGOTA',
          };
        }
        return null;
      },
    },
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
    jwtid: '123e4567-e89b-42d3-a456-426614174111',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

function getWithAuth(path) {
  return request(app)
    .get(path)
    .set('Authorization', authHeader());
}

describe('/api/members', () => {
  it('requires authentication to list members', async () => {
    const response = await request(app).get('/api/members');

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('lists members with dynamic statuses and gives active status priority', async () => {
    const response = await getWithAuth('/api/members');

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 20,
      total: 5,
      totalPages: 1,
    });
    const statusById = Object.fromEntries(response.body.data.items.map(({ id, status }) => [id, status]));
    assert.equal(statusById[1], 'BERTUGAS');
    assert.equal(statusById[2], 'AKAN_BERTUGAS');
    assert.equal(statusById[3], 'KOSONG');
    assert.equal(statusById[4], 'BERTUGAS');
    assert.equal(statusById[5], 'KOSONG');
    assert.equal('assignments' in response.body.data.items[0], false);
  });

  it('paginates the member list and applies the query to Prisma', async () => {
    const response = await getWithAuth('/api/members?page=2&limit=2');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.items.length, 2);
    assert.deepEqual(response.body.data.pagination, {
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
    });
    assert.equal(lastFindManyArgs.skip, 2);
    assert.equal(lastFindManyArgs.take, 2);
  });

  it('rejects pagination above the maximum limit', async () => {
    const response = await getWithAuth('/api/members?limit=101');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns member detail with status based on assignments', async () => {
    const response = await getWithAuth('/api/members/2');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.id, 2);
    assert.equal(response.body.data.status, 'AKAN_BERTUGAS');
  });

  it('returns 404 for a missing member and rejects IDs outside Prisma Int', async () => {
    const missing = await getWithAuth('/api/members/200');
    const invalidId = await getWithAuth('/api/members/2147483648');

    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'MEMBER_NOT_FOUND');
    assert.equal(invalidId.status, 400);
    assert.equal(invalidId.body.error.code, 'VALIDATION_ERROR');
  });

  it('creates a member with trimmed name and empty status', async () => {
    const response = await request(app)
      .post('/api/members')
      .set('Authorization', authHeader())
      .send({ fullName: '  New Member  ', division: 'FOTOGRAFI' });

    assert.equal(response.status, 201);
    assert.equal(response.body.data.fullName, 'New Member');
    assert.equal(response.body.data.status, 'KOSONG');
  });

  it('validates member name and division', async () => {
    const blankName = await request(app)
      .post('/api/members')
      .set('Authorization', authHeader())
      .send({ fullName: '   ', division: 'FOTOGRAFI' });
    const longName = await request(app)
      .post('/api/members')
      .set('Authorization', authHeader())
      .send({ fullName: 'M'.repeat(151), division: 'FOTOGRAFI' });
    const invalidDivision = await request(app)
      .post('/api/members')
      .set('Authorization', authHeader())
      .send({ fullName: 'Valid Name', division: 'DESIGN' });

    assert.equal(blankName.status, 400);
    assert.equal(blankName.body.error.code, 'VALIDATION_ERROR');
    assert.equal(longName.status, 400);
    assert.equal(invalidDivision.status, 400);
  });

  it('updates a member and returns its recalculated status', async () => {
    const response = await request(app)
      .put('/api/members/2')
      .set('Authorization', authHeader())
      .send({ fullName: '  Updated Member ', division: 'DRONE' });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.fullName, 'Updated Member');
    assert.equal(response.body.data.division, 'DRONE');
    assert.equal(response.body.data.status, 'AKAN_BERTUGAS');
  });

  it('returns 404 when updating a missing member', async () => {
    const response = await request(app)
      .put('/api/members/200')
      .set('Authorization', authHeader())
      .send({ fullName: 'Missing Member', division: 'LED' });

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'MEMBER_NOT_FOUND');
  });

  it('deletes a member with no assignments in a serializable transaction', async () => {
    const response = await request(app)
      .delete('/api/members/5')
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(deletedMemberId, 5);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
  });

  it('rejects deletion when the member has only a completed assignment', async () => {
    const response = await request(app)
      .delete('/api/members/3')
      .set('Authorization', authHeader());

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'MEMBER_HAS_ASSIGNMENTS');
    assert.equal(deletedMemberId, null);
  });

  it('preserves a member linked to an account, including an inactive account', async () => {
    members[4].user = { id: 42, isActive: false };
    const response = await request(app).delete('/api/members/5').set('Authorization', authHeader());
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'MEMBER_HAS_DEPENDENCIES');
    assert.equal(deletedMemberId, null);
  });

  it('maps a foreign-key restriction during member deletion to HTTP 409', async () => {
    deleteError = Object.assign(new Error('foreign key'), { code: 'P2003' });
    const response = await request(app).delete('/api/members/5').set('Authorization', authHeader());
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'MEMBER_HAS_DEPENDENCIES');
    assert.equal(deletedMemberId, null);
  });

  it('maps a Prisma serialization failure to HTTP 409', async () => {
    transactionError = Object.assign(new Error('serialization conflict'), { code: 'P2034' });
    const response = await request(app)
      .delete('/api/members/5')
      .set('Authorization', authHeader());
    transactionError = null;

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'MEMBER_CONCURRENT_MODIFICATION');
  });

  it('requires authentication for create, update, and delete', async () => {
    const create = await request(app).post('/api/members').send({ fullName: 'New', division: 'LED' });
    const update = await request(app).put('/api/members/5').send({ fullName: 'New', division: 'LED' });
    const remove = await request(app).delete('/api/members/5');

    assert.equal(create.status, 401);
    assert.equal(update.status, 401);
    assert.equal(remove.status, 401);
    assert.equal(create.body.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(update.body.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(remove.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('forbids ANGGOTA from managing members', async () => {
    const memberAuth = authHeader('100');
    const list = await request(app).get('/api/members').set('Authorization', memberAuth);
    const create = await request(app)
      .post('/api/members')
      .set('Authorization', memberAuth)
      .send({ fullName: 'New', division: 'LED' });
    const update = await request(app)
      .put('/api/members/5')
      .set('Authorization', memberAuth)
      .send({ fullName: 'New', division: 'LED' });
    const remove = await request(app)
      .delete('/api/members/5')
      .set('Authorization', memberAuth);

    assert.equal(list.status, 403);
    assert.equal(list.body.error.code, 'FORBIDDEN');
    assert.equal(create.status, 403);
    assert.equal(create.body.error.code, 'FORBIDDEN');
    assert.equal(update.status, 403);
    assert.equal(update.body.error.code, 'FORBIDDEN');
    assert.equal(remove.status, 403);
    assert.equal(remove.body.error.code, 'FORBIDDEN');
  });

  it('denies management reads to ANGGOTA and unauthenticated callers', async () => {
    for (const path of ['/api/members', `/api/members/5`]) {
      const member = await request(app).get(path).set('Authorization', authHeader('100'));
      assert.equal(member.status, 403);
      assert.equal(member.body.error.code, 'FORBIDDEN');
      assert.equal('data' in member.body, false);

      const unauthenticated = await request(app).get(path);
      assert.equal(unauthenticated.status, 401);
      assert.equal(unauthenticated.body.error.code, 'AUTHENTICATION_REQUIRED');
    }
  });
});
