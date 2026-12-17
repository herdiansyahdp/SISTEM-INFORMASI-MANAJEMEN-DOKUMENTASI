
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'event-task-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };

const event = {
  id: 31,
  name: 'Pelatihan Dokumentasi',
  startTime: new Date('2026-12-01T09:00:00.000Z'),
  endTime: new Date('2026-12-01T12:00:00.000Z'),
};

const service = { id: 2, name: 'FOTOGRAFI' };

const task = {
  id: 41,
  eventId: event.id,
  serviceId: service.id,
  requiredMemberCount: 3,
  roleNote: 'Dokumentasi utama',
  staffingDeadline: null,
  status: 'BELUM_DIMULAI',
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  updatedAt: new Date('2026-11-01T00:00:00.000Z'),
};

let app;
let tasks;
let eventMissing;
let taskMissing;
let assignmentsCount;
let serviceAttached;
let lastFindManyArgs;
let lastTransactionOptions;
let lastCreateData;
let lastUpdateData;
let deletedTaskId;
let transactionError;

function resetState() {
  tasks = [{ ...task }];
  eventMissing = false;
  taskMissing = false;
  assignmentsCount = 0;
  serviceAttached = true;
  lastFindManyArgs = null;
  lastTransactionOptions = null;
  lastCreateData = null;
  lastUpdateData = null;
  deletedTaskId = null;
  transactionError = null;
}

before(() => {
  resetState();

  const prismaMock = {
    event: {
      findUnique: async ({ where }) => {
        if (eventMissing || where.id !== event.id) return null;
        return { id: event.id };
      },
    },

    eventService: {
      findUnique: async ({ where }) => {
        if (
          !serviceAttached ||
          where.eventId_serviceId.eventId !== event.id ||
          where.eventId_serviceId.serviceId !== service.id
        ) {
          return null;
        }

        return { eventId: event.id };
      },
    },

    eventTask: {
      findMany: async (args) => {
        lastFindManyArgs = args;
        return tasks.filter((item) => item.eventId === args.where.eventId)
          .slice(args.skip, args.skip + args.take)
          .map((item) => ({
            ...item,
            service,
            event,
          }));
      },

      count: async () => tasks.length,

      findUnique: async ({ where, select }) => {
        if (taskMissing || where.id !== task.id) return null;

        if (select?._count) {
          return {
            id: task.id,
            _count: { assignments: assignmentsCount },
          };
        }

        if (select?.eventId && !select?.status) {
          return { id: task.id, eventId: task.eventId };
        }

        return { ...tasks[0], service, event };
      },

      create: async ({ data }) => {
        lastCreateData = data;

        const created = {
          ...task,
          ...data,
          id: 42,
          service,
          event,
        };

        tasks.push(created);
        return created;
      },

      update: async ({ where, data }) => {
        if (taskMissing || where.id !== task.id) {
          throw Object.assign(new Error('Record not found'), { code: 'P2025' });
        }

        lastUpdateData = data;

        const updated = {
          ...tasks[0],
          ...data,
          service,
          event,
        };

        tasks[0] = updated;
        return updated;
      },

      delete: async ({ where }) => {
        if (taskMissing || where.id !== task.id) {
          throw Object.assign(new Error('Record not found'), { code: 'P2025' });
        }

        deletedTaskId = where.id;
        return tasks.shift();
      },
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
            email: 'member@example.test',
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

    if (!sql.includes('FROM events')) {
      throw new Error(`Unexpected raw query: ${sql}`);
    }

    return !eventMissing && id === event.id
      ? [{
          id: event.id,
          startTime: event.startTime,
          endTime: event.endTime,
        }]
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

function getWithAuth(path, subject = '9') {
  return request(app)
    .get(path)
    .set('Authorization', authHeader(subject));
}

function validInput(overrides = {}) {
  return {
    eventId: event.id,
    serviceId: service.id,
    requiredMemberCount: 3,
    roleNote: 'Dokumentasi utama',
    ...overrides,
  };
}

describe('/api/event-tasks', () => {
  it('requires authentication to list tasks', async () => {
    const response = await request(app)
      .get(`/api/event-tasks?eventId=${event.id}`);

    assert.equal(response.status, 401);
  });

  it('lists tasks with pagination and related data', async () => {
    resetState();

    const response = await getWithAuth(
      `/api/event-tasks?eventId=${event.id}`,
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.items[0].id, task.id);
    assert.equal(response.body.data.items[0].service.name, service.name);
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
  });

  it('applies pagination to the Prisma query', async () => {
    resetState();

    const response = await getWithAuth(
      `/api/event-tasks?eventId=${event.id}&page=2&limit=5`,
    );

    assert.equal(response.status, 200);
    assert.equal(lastFindManyArgs.skip, 5);
    assert.equal(lastFindManyArgs.take, 5);
  });

  it('rejects invalid event ID and pagination', async () => {
    const response = await getWithAuth('/api/event-tasks?eventId=0');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns 404 when the event does not exist', async () => {
    resetState();
    eventMissing = true;

    const response = await getWithAuth(
      '/api/event-tasks?eventId=999',
    );

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_NOT_FOUND');
  });

  it('returns task detail', async () => {
    resetState();

    const response = await getWithAuth(
      `/api/event-tasks/${task.id}`,
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.data.id, task.id);
    assert.equal(response.body.data.status, 'BELUM_DIMULAI');
  });

  it('returns 404 for a missing task', async () => {
    resetState();
    taskMissing = true;

    const response = await getWithAuth('/api/event-tasks/999');

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_TASK_NOT_FOUND');
  });

  it('creates a task in a serializable transaction', async () => {
    resetState();

    const response = await request(app)
      .post('/api/event-tasks')
      .set('Authorization', authHeader())
      .send(validInput());

    assert.equal(response.status, 201);
    assert.equal(response.body.data.eventId, event.id);
    assert.equal(response.body.data.serviceId, service.id);
    assert.equal(response.body.data.status, 'BELUM_DIMULAI');
    assert.equal(lastCreateData.requiredMemberCount, 3);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
  });

  it('rejects a service not attached to the event', async () => {
    resetState();
    serviceAttached = false;

    const response = await request(app)
      .post('/api/event-tasks')
      .set('Authorization', authHeader())
      .send(validInput());

    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'SERVICE_NOT_ATTACHED_TO_EVENT');
  });

  it('rejects invalid task input', async () => {
    const response = await request(app)
      .post('/api/event-tasks')
      .set('Authorization', authHeader())
      .send(validInput({ requiredMemberCount: 0 }));

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('updates a task in a serializable transaction', async () => {
    resetState();

    const response = await request(app)
      .put(`/api/event-tasks/${task.id}`)
      .set('Authorization', authHeader())
      .send({ requiredMemberCount: 5, roleNote: 'Kamera utama' });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.requiredMemberCount, 5);
    assert.equal(lastUpdateData.requiredMemberCount, 5);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
  });

  it('rejects an empty update body', async () => {
    const response = await request(app)
      .put(`/api/event-tasks/${task.id}`)
      .set('Authorization', authHeader())
      .send({});

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns 404 when updating a missing task', async () => {
    resetState();
    taskMissing = true;

    const response = await request(app)
      .put('/api/event-tasks/999')
      .set('Authorization', authHeader())
      .send({ requiredMemberCount: 4 });

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'EVENT_TASK_NOT_FOUND');
  });

  it('rejects changing to a service not attached to the event', async () => {
    resetState();
    serviceAttached = false;

    const response = await request(app)
      .put(`/api/event-tasks/${task.id}`)
      .set('Authorization', authHeader())
      .send({ serviceId: 999 });

    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'SERVICE_NOT_ATTACHED_TO_EVENT');
  });

  it('deletes a task without assignments', async () => {
    resetState();

    const response = await request(app)
      .delete(`/api/event-tasks/${task.id}`)
      .set('Authorization', authHeader());

    assert.equal(response.status, 200);
    assert.equal(deletedTaskId, task.id);
    assert.equal(lastTransactionOptions.isolationLevel, 'Serializable');
  });

  it('prevents deleting a task that has assignments', async () => {
    resetState();
    assignmentsCount = 1;

    const response = await request(app)
      .delete(`/api/event-tasks/${task.id}`)
      .set('Authorization', authHeader());

    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'EVENT_TASK_HAS_ASSIGNMENTS');
    assert.equal(deletedTaskId, null);
  });

  it('requires ADMIN for mutations', async () => {
    const memberAuth = authHeader('10');

    const createResponse = await request(app)
      .post('/api/event-tasks')
      .set('Authorization', memberAuth)
      .send(validInput());

    const updateResponse = await request(app)
      .put(`/api/event-tasks/${task.id}`)
      .set('Authorization', memberAuth)
      .send({ requiredMemberCount: 4 });

    const deleteResponse = await request(app)
      .delete(`/api/event-tasks/${task.id}`)
      .set('Authorization', memberAuth);

    assert.equal(createResponse.status, 403);
    assert.equal(updateResponse.status, 403);
    assert.equal(deleteResponse.status, 403);
  });

  it('allows ANGGOTA to read tasks', async () => {
    const memberAuth = authHeader('10');

    const listResponse = await request(app)
      .get(`/api/event-tasks?eventId=${event.id}`)
      .set('Authorization', memberAuth);

    const detailResponse = await request(app)
      .get(`/api/event-tasks/${task.id}`)
      .set('Authorization', memberAuth);

    assert.equal(listResponse.status, 200);
    assert.equal(detailResponse.status, 200);
  });
});
