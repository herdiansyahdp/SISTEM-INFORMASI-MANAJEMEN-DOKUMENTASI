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

before(() => {
  createdEvent = null;
  eventCreateError = null;
  const prismaMock = {
    event: {
      findMany: async (args) => {
        lastFindManyArgs = args;
        return eventRows.slice(args.skip, args.skip + args.take);
      },
      count: async () => eventRows.length,
      findUnique: async ({ where }) => where.id === existingEvent.id ? existingEvent : null,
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
    },
    service: {
      findMany: async ({ where }) => services.filter(({ id }) => where.id.in.includes(id)),
    },
    revokedToken: {
      findUnique: async () => null,
    },
    user: {
      findUnique: async ({ where }) => where.id === 9
        ? { id: 9, name: 'Event Admin', username: 'event-admin', email: 'event@example.test' }
        : null,
    },
  };
  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader() {
  const token = jwt.sign({}, secret, {
    subject: '9',
    jwtid: '123e4567-e89b-42d3-a456-426614174999',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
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
  it('uses default pagination and lists events with their services', async () => {
    const response = await request(app).get('/api/events');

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
    const response = await request(app).get('/api/events?page=2&limit=1');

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
    const response = await request(app).get('/api/events?limit=101');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('accepts the maximum limit', async () => {
    const response = await request(app).get('/api/events?limit=100');

    assert.equal(response.status, 200);
    assert.equal(response.body.data.pagination.limit, 100);
    assert.equal(lastFindManyArgs.take, 100);
  });

  it('returns one event with its services', async () => {
    const response = await request(app).get(`/api/events/${existingEvent.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.name, existingEvent.name);
    assert.deepEqual(response.body.data.services, [services[0]]);
  });

  it('returns 404 when the event does not exist', async () => {
    const response = await request(app).get('/api/events/999');

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('rejects event IDs outside the Prisma Int range', async () => {
    const response = await request(app).get('/api/events/2147483648');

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
});
