import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'event-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };
const startTime = '2026-12-01T09:00:00.000Z';
const endTime = '2026-12-01T12:00:00.000Z';
const services = [
  { id: 2, name: 'FOTOGRAFI' },
  { id: 4, name: 'VIDEOGRAFI' },
];
const existingEvent = {
  id: 31,
  name: 'Pelatihan Dokumentasi',
  description: 'Pelatihan internal.',
  startTime: new Date(startTime),
  endTime: new Date(endTime),
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  updatedAt: new Date('2026-11-01T00:00:00.000Z'),
  services: [{ service: services[0] }],
};
const laterEvent = {
  ...existingEvent,
  id: 32,
  name: 'Acara Berikutnya',
  startTime: new Date('2026-12-02T09:00:00.000Z'),
  endTime: new Date('2026-12-02T12:00:00.000Z'),
  services: [{ service: services[1] }],
};
const eventRows = [existingEvent, laterEvent];
let app;
let createdEvent;
let eventCreateError;
let lastFindManyArgs;
let resourceCounts;
let eventMissing;
let eventUpdateError;
let eventDeleteError;
let transactionError;
let lastTransactionOptions;
let lastUpdateData;
let lastRelationDeleteWhere;
let lastRelationCreateMany;
let deletedEventId;

function resetMutationState() {
  resourceCounts = { assignments: 0, equipment: 0, tasks: 0 };
  eventMissing = false;
  eventUpdateError = null;
  eventDeleteError = null;
  transactionError = null;
  lastTransactionOptions = null;
  lastUpdateData = null;
  lastRelationDeleteWhere = null;
  lastRelationCreateMany = null;
  deletedEventId = null;
}

before(() => {
  createdEvent = null;
  eventCreateError = null;
  resetMutationState();
  const prismaMock = {
    event: {
      findMany: async (args) => {
        lastFindManyArgs = args;
        return eventRows.slice(args.skip, args.skip + args.take);
      },
      count: async () => eventRows.length,
      findUnique: async ({ where, select }) => {
        if (eventMissing || where.id !== existingEvent.id) return null;
        if (select?._count) return { ...existingEvent, _count: { ...resourceCounts } };
        if (select?.services && lastUpdateData) {
          return {
            ...existingEvent,
            ...lastUpdateData,
            services: (lastRelationCreateMany ?? []).map(({ serviceId }) => ({
              service: services.find((service) => service.id === serviceId),
            })),
          };
        }
        return existingEvent;
      },
      create: async ({ data }) => {
        if (eventCreateError) throw eventCreateError;
        createdEvent = data;
        return {
          ...existingEvent,
          ...data,
          id: 33,
          services: data.services.create.map(({ service }) => ({
            service: services.find((item) => item.id === service.connect.id),
          })),
        };
      },
      update: async ({ where, data }) => {
        if (eventUpdateError) throw eventUpdateError;
        if (eventMissing || where.id !== existingEvent.id) {
          throw Object.assign(new Error('record not found'), { code: 'P2025' });
        }
        lastUpdateData = data;
        return { id: where.id };
      },
      delete: async ({ where }) => {
        if (eventDeleteError) throw eventDeleteError;
        if (eventMissing || where.id !== existingEvent.id) {
          throw Object.assign(new Error('record not found'), { code: 'P2025' });
        }
        deletedEventId = where.id;
        return existingEvent;
      },
    },
    eventService: {
      deleteMany: async ({ where }) => {
        lastRelationDeleteWhere = where;
        return { count: 1 };
      },
      createMany: async ({ data }) => {
        lastRelationCreateMany = data;
        return { count: data.length };
      },
    },
    service: {
      findMany: async ({ where }) => services.filter(({ id }) => where.id.in.includes(id)),
    },
    revokedToken: {
      findUnique: async () => null,
    },
    user: {
      findUnique: async ({ where }) => {
        if (where.id === 9) {
          return {
            id: 9,
            name: 'Event Admin',
            username: 'event-admin',
            email: 'event@example.test',
            role: 'ADMIN',
          };
        }
        if (where.id === 10) {
          return {
            id: 10,
            name: 'Event Member',
            username: 'event-member',
            email: 'event-member@example.test',
            role: 'ANGGOTA',
          };
        }
        return null;
      },
    },
  };
  prismaMock.$queryRaw = async (query) => {
    const sql = query.sql ?? query.text;
    const [id] = query.values;
    if (!sql.includes('FROM events')) throw new Error(`Unexpected raw query: ${sql}`);
    return !eventMissing && id === existingEvent.id
      ? [{ id, startTime: existingEvent.startTime, endTime: existingEvent.endTime }]
      : [];
  };
  prismaMock.$transaction = async (callback, options) => {
    lastTransactionOptions = options;
    if (transactionError) throw transactionError;
    return callback(prismaMock);
  };
  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '9') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174999',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

function getWithAuth(path) {
  return request(app)
    .get(path)
    .set('Authorization', authHeader());
}

function validInput(overrides = {}) {
  return {
    name: 'Acara SIMDOK',
    description: 'Deskripsi acara.',
    startTime,
    endTime,
    serviceIds: [2, 4],
    ...overrides,
  };
}

describe('/api/events', () => {
  it('requires authentication to list events', async () => {
    const response = await request(app).get('/api/events');

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('uses default pagination and lists events with their services', async () => {
    const response = await getWithAuth('/api/events');

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.items[0].id, existingEvent.id);
    assert.deepEqual(response.body.data.items[0].services, [services[0]]);
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });
    assert.equal(lastFindManyArgs.skip, 0);
    assert.equal(lastFindManyArgs.take, 20);
  });

  it('applies requested page and limit to the Prisma query', async () => {
    const response = await getWithAuth('/api/events?page=2&limit=1');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.items.length, 1);
    assert.equal(response.body.data.items[0].id, laterEvent.id);
    assert.deepEqual(response.body.data.pagination, {
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
    assert.equal(lastFindManyArgs.skip, 1);
    assert.equal(lastFindManyArgs.take, 1);
  });

  it('rejects a limit above the maximum', async () => {
    const response = await getWithAuth('/api/events?limit=101');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('accepts the maximum limit', async () => {
    const response = await getWithAuth('/api/events?limit=100');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.pagination.limit, 100);
    assert.equal(lastFindManyArgs.take, 100);
  });

  it('returns one event with its services', async () => {
    const response = await getWithAuth(`/api/events/${existingEvent.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.name, existingEvent.name);
    assert.deepEqual(response.body.data.services, [services[0]]);
  });

  it('returns 404 when the event does not exist', async () => {
    const response = await getWithAuth('/api/events/999');

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('rejects event IDs outside the Prisma Int range', async () => {
    const response = await getWithAuth('/api/events/2147483648');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('creates an event and connects existing services', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput());

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, 'Acara SIMDOK');
    assert.deepEqual(response.body.data.services, services);
    assert.equal(createdEvent.startTime.toISOString(), startTime);
    assert.equal(createdEvent.endTime.toISOString(), endTime);
    assert.deepEqual(createdEvent.services.create, [
      { service: { connect: { id: 2 } } },
      { service: { connect: { id: 4 } } },
    ]);
  });

  it('rejects end time that is not later than start time', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput({ endTime: startTime }));

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.ok(response.body.error.details.some(({ path }) => path.includes('endTime')));
  });

  it('rejects descriptions that exceed the MySQL TEXT byte capacity', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput({ description: 'é'.repeat(32_768) }));

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.ok(response.body.error.details.some(({ path }) => path.includes('description')));
  });

  it('rejects service IDs that do not exist', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput({ serviceIds: [2, 999] }));

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'SERVICE_NOT_FOUND');
  });

  it('rejects service IDs outside the Prisma Int range', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput({ serviceIds: [2_147_483_648] }));

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('maps a missing service during nested create to 404', async () => {
    eventCreateError = Object.assign(new Error('related record disappeared'), { code: 'P2025' });
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', authHeader())
      .send(validInput());
    eventCreateError = null;

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'SERVICE_NOT_FOUND');
  });

  it('requires authentication to create an event', async () => {
    const response = await request(app).post('/api/events').send(validInput());

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('updates event fields and replaces services in a serializable transaction', async () => {
    resetMutationState();
    const input = validInput({
      name: 'Acara diperbarui',
      description: null,
      startTime: '2026-12-03T09:00:00.000Z',
      endTime: '2026-12-03T12:00:00.000Z',
      serviceIds: [4],
    });
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(input);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, input.name);
    assert.equal(response.body.data.description, null);
    assert.deepEqual(response.body.data.services, [services[1]]);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
    assert.deepEqual(lastRelationDeleteWhere, { eventId: existingEvent.id });
    assert.deepEqual(lastRelationCreateMany, [{ eventId: existingEvent.id, serviceId: 4 }]);
    assert.equal(lastUpdateData.startTime.toISOString(), input.startTime);
    assert.equal(lastUpdateData.endTime.toISOString(), input.endTime);
  });

  it('allows name and description updates with assignments and equipment when schedule is unchanged', async () => {
    resetMutationState();
    resourceCounts = { assignments: 1, equipment: 1 };
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(validInput({ name: 'Nama baru', description: 'Deskripsi baru.' }));

    assert.equal(response.status, 200);
    assert.equal(response.body.data.name, 'Nama baru');
    assert.equal(response.body.data.description, 'Deskripsi baru.');
    assert.equal(lastUpdateData.startTime.getTime(), existingEvent.startTime.getTime());
    assert.equal(lastUpdateData.endTime.getTime(), existingEvent.endTime.getTime());
  });

  it('rejects an invalid update range', async () => {
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(validInput({ endTime: startTime }));

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns 404 when updating a missing event', async () => {
    resetMutationState();
    eventMissing = true;
    const response = await request(app)
      .put('/api/events/999')
      .set('Authorization', authHeader())
      .send(validInput());

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('blocks schedule changes when assignments exist', async () => {
    resetMutationState();
    resourceCounts.assignments = 1;
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(validInput({ startTime: '2026-12-04T09:00:00.000Z', endTime: '2026-12-04T12:00:00.000Z' }));

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_SCHEDULE_LOCKED');
    assert.equal(lastRelationDeleteWhere, null);
    assert.equal(lastUpdateData, null);
  });

  it('blocks schedule changes when equipment is allocated', async () => {
    resetMutationState();
    resourceCounts.equipment = 1;
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(validInput({ startTime: '2026-12-04T09:00:00.000Z', endTime: '2026-12-04T12:00:00.000Z' }));

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_SCHEDULE_LOCKED');
    assert.equal(lastRelationDeleteWhere, null);
    assert.equal(lastUpdateData, null);
  });

  it('deletes an event with no assignments or equipment', async () => {
    resetMutationState();
    const response = await request(app)
      .delete(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(deletedEventId, existingEvent.id);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
  });

  it('returns 409 and preserves an event with assignments', async () => {
    resetMutationState();
    resourceCounts.assignments = 1;
    const response = await request(app)
      .delete(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader());

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_HAS_DEPENDENCIES');
    assert.equal(deletedEventId, null);
  });

  it('returns 409 and preserves an event with equipment allocations', async () => {
    resetMutationState();
    resourceCounts.equipment = 1;
    const response = await request(app)
      .delete(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader());

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_HAS_DEPENDENCIES');
    assert.equal(deletedEventId, null);
  });

  it('returns 409 and preserves an event with an EventTask', async () => {
    resetMutationState();
    resourceCounts.tasks = 1;
    const response = await request(app).delete(`/api/events/${existingEvent.id}`).set('Authorization', authHeader());
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_HAS_DEPENDENCIES');
    assert.equal(deletedEventId, null);
  });

  it('maps a foreign-key restriction during event deletion to HTTP 409', async () => {
    resetMutationState();
    eventDeleteError = Object.assign(new Error('foreign key'), { code: 'P2003' });
    const response = await request(app).delete(`/api/events/${existingEvent.id}`).set('Authorization', authHeader());
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_HAS_DEPENDENCIES');
    assert.equal(deletedEventId, null);
  });

  it('maps a Prisma serialization failure during update to HTTP 409', async () => {
    resetMutationState();
    transactionError = Object.assign(new Error('serialization conflict'), { code: 'P2034' });
    const response = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', authHeader())
      .send(validInput());
    transactionError = null;

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_CONCURRENT_MODIFICATION');
  });

  it('returns 404 when deleting a missing event', async () => {
    resetMutationState();
    eventMissing = true;
    const response = await request(app)
      .delete('/api/events/999')
      .set('Authorization', authHeader());

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('requires authentication for update and delete', async () => {
    const updateResponse = await request(app).put(`/api/events/${existingEvent.id}`).send(validInput());
    const deleteResponse = await request(app).delete(`/api/events/${existingEvent.id}`);

    assert.equal(updateResponse.status, 401);
    assert.equal(updateResponse.body.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(deleteResponse.status, 401);
    assert.equal(deleteResponse.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('forbids ANGGOTA from managing events', async () => {
    const memberAuth = authHeader('10');
    const listResponse = await request(app).get('/api/events').set('Authorization', memberAuth);
    const createResponse = await request(app).post('/api/events').set('Authorization', memberAuth).send(validInput());
    const updateResponse = await request(app)
      .put(`/api/events/${existingEvent.id}`)
      .set('Authorization', memberAuth)
      .send(validInput());
    const deleteResponse = await request(app)
      .delete(`/api/events/${existingEvent.id}`)
      .set('Authorization', memberAuth);

    assert.equal(listResponse.status, 403);
    assert.equal(listResponse.body.error.code, 'FORBIDDEN');
    assert.equal(createResponse.status, 403);
    assert.equal(createResponse.body.error.code, 'FORBIDDEN');
    assert.equal(updateResponse.status, 403);
    assert.equal(updateResponse.body.error.code, 'FORBIDDEN');
    assert.equal(deleteResponse.status, 403);
    assert.equal(deleteResponse.body.error.code, 'FORBIDDEN');
  });

  it('denies management reads to ANGGOTA and unauthenticated callers', async () => {
    for (const path of ['/api/events', `/api/events/${existingEvent.id}`]) {
      const member = await request(app).get(path).set('Authorization', authHeader('10'));
      assert.equal(member.status, 403);
      assert.equal(member.body.error.code, 'FORBIDDEN');
      assert.equal('data' in member.body, false);

      const unauthenticated = await request(app).get(path);
      assert.equal(unauthenticated.status, 401);
      assert.equal(unauthenticated.body.error.code, 'AUTHENTICATION_REQUIRED');
    }
  });
});
