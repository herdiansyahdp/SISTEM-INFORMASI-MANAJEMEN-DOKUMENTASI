import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'equipment-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };

let app;
let items;
let nextId;
let createError;
let deletedId;

beforeEach(() => {
  items = [
    {
      id: 1,
      name: 'Drone DJI Mavic',
      description: 'Unit drone utama.',
      totalQuantity: 3,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      events: [
        {
          quantity: 2,
          event: {
            startTime: new Date('2026-12-20T09:00:00.000Z'),
            endTime: new Date('2026-12-20T12:00:00.000Z'),
          },
        },
        {
          quantity: 1,
          event: {
            startTime: new Date('2026-12-20T11:00:00.000Z'),
            endTime: new Date('2026-12-20T14:00:00.000Z'),
          },
        },
      ],
    },
    {
      id: 2,
      name: 'Kamera Sony A7IV',
      description: null,
      totalQuantity: 5,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      events: [],
    },
  ];
  nextId = 3;
  createError = null;
  deletedId = null;

  const stripEvents = ({ events, ...rest }) => rest;

  const prismaMock = {
    equipment: {
      findMany: async ({ skip, take }) => [...items]
        .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
        .slice(skip, skip + take)
        .map(stripEvents),
      count: async () => items.length,
      findUnique: async ({ where, select }) => {
        const found = items.find((item) => item.id === where.id);
        if (!found) return null;
        if (select?._count) return { id: found.id, _count: { events: found.events.length } };
        if (select?.events) return { id: found.id, events: found.events };
        return stripEvents(found);
      },
      create: async ({ data }) => {
        if (createError) throw createError;
        if (items.some((item) => item.name === data.name)) {
          throw Object.assign(new Error('unique'), { code: 'P2002' });
        }
        const created = {
          id: nextId++,
          description: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
          events: [],
        };
        items.push(created);
        return stripEvents(created);
      },
      update: async ({ where, data }) => {
        const found = items.find((item) => item.id === where.id);
        if (!found) throw Object.assign(new Error('not found'), { code: 'P2025' });
        if (items.some((item) => item.id !== where.id && item.name === data.name)) {
          throw Object.assign(new Error('unique'), { code: 'P2002' });
        }
        Object.assign(found, data, { updatedAt: new Date() });
        return stripEvents(found);
      },
      delete: async ({ where }) => {
        const index = items.findIndex((item) => item.id === where.id);
        if (index < 0) throw Object.assign(new Error('not found'), { code: 'P2025' });
        deletedId = where.id;
        return stripEvents(items.splice(index, 1)[0]);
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

  prismaMock.$transaction = async (callback) => callback(prismaMock);
  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '1') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174777',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

describe('/api/equipment', () => {
  it('requires authentication to list equipment', async () => {
    const response = await request(app).get('/api/equipment');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('lists equipment for ADMIN ordered by name ascending with pagination', async () => {
    const response = await request(app)
      .get('/api/equipment?page=1&limit=10')
      .set('Authorization', authHeader('1'));

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.items.length, 2);
    assert.equal(response.body.data.items[0].name, 'Drone DJI Mavic');
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
    });
  });

  it('returns equipment detail or 404 for ADMIN when missing', async () => {
    const found = await request(app).get('/api/equipment/1').set('Authorization', authHeader('1'));
    const missing = await request(app).get('/api/equipment/999').set('Authorization', authHeader('1'));
    const invalid = await request(app).get('/api/equipment/abc').set('Authorization', authHeader('1'));

    assert.equal(found.status, 200);
    assert.equal(found.body.data.name, 'Drone DJI Mavic');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'EQUIPMENT_NOT_FOUND');
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  });

  it('allows ADMIN to create equipment and rejects duplicate names or invalid quantity', async () => {
    const created = await request(app)
      .post('/api/equipment')
      .set('Authorization', authHeader('1'))
      .send({ name: 'Tripod Manfrotto', description: 'Tripod video', totalQuantity: 4 });
    const duplicate = await request(app)
      .post('/api/equipment')
      .set('Authorization', authHeader('1'))
      .send({ name: 'Drone DJI Mavic', totalQuantity: 2 });
    const invalidQty = await request(app)
      .post('/api/equipment')
      .set('Authorization', authHeader('1'))
      .send({ name: 'Lensa 50mm', totalQuantity: 0 });

    assert.equal(created.status, 201);
    assert.equal(created.body.data.name, 'Tripod Manfrotto');
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'EQUIPMENT_NAME_ALREADY_EXISTS');
    assert.equal(invalidQty.status, 400);
    assert.equal(invalidQty.body.error.code, 'VALIDATION_ERROR');
  });

  it('blocks lowering totalQuantity below peak concurrent usage on update', async () => {
    const blocked = await request(app)
      .put('/api/equipment/1')
      .set('Authorization', authHeader('1'))
      .send({ name: 'Drone DJI Mavic', description: 'Unit drone utama.', totalQuantity: 2 });
    const allowed = await request(app)
      .put('/api/equipment/1')
      .set('Authorization', authHeader('1'))
      .send({ name: 'Drone DJI Mavic Pro', description: null, totalQuantity: 3 });

    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'EQUIPMENT_QUANTITY_BELOW_ALLOCATED');
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.data.name, 'Drone DJI Mavic Pro');
  });

  it('deletes unallocated equipment and blocks deleting allocated equipment with 409', async () => {
    const blocked = await request(app)
      .delete('/api/equipment/1')
      .set('Authorization', authHeader('1'));
    const deleted = await request(app)
      .delete('/api/equipment/2')
      .set('Authorization', authHeader('1'));

    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'EQUIPMENT_HAS_ALLOCATIONS');
    assert.equal(deleted.status, 200);
    assert.equal(deletedId, 2);
  });

  it('forbids ANGGOTA from creating, updating, or deleting equipment', async () => {
    const memberAuth = authHeader('2');
    const create = await request(app)
      .post('/api/equipment')
      .set('Authorization', memberAuth)
      .send({ name: 'Mic Wireless', totalQuantity: 2 });
    const update = await request(app)
      .put('/api/equipment/2')
      .set('Authorization', memberAuth)
      .send({ name: 'Kamera Sony', totalQuantity: 5 });
    const remove = await request(app)
      .delete('/api/equipment/2')
      .set('Authorization', memberAuth);

    assert.equal(create.status, 403);
    assert.equal(create.body.error.code, 'FORBIDDEN');
    assert.equal(update.status, 403);
    assert.equal(update.body.error.code, 'FORBIDDEN');
    assert.equal(remove.status, 403);
    assert.equal(remove.body.error.code, 'FORBIDDEN');
  });

  it('denies management reads to ANGGOTA and unauthenticated callers', async () => {
    for (const path of ['/api/equipment', `/api/equipment/2`]) {
      const member = await request(app).get(path).set('Authorization', authHeader('2'));
      assert.equal(member.status, 403);
      assert.equal(member.body.error.code, 'FORBIDDEN');
      assert.equal('data' in member.body, false);

      const unauthenticated = await request(app).get(path);
      assert.equal(unauthenticated.status, 401);
      assert.equal(unauthenticated.body.error.code, 'AUTHENTICATION_REQUIRED');
    }
  });
});
