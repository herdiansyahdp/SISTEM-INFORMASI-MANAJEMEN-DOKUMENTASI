import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'event-equipment-test-secret-with-at-least-thirty-two-bytes';
const config = { JWT_SECRET: secret, JWT_EXPIRES_IN: '10m' };

let app;
let events;
let equipmentList;
let allocations;

beforeEach(() => {
  events = [
    {
      id: 10,
      name: 'Event Pagi',
      startTime: new Date('2026-12-20T08:00:00.000Z'),
      endTime: new Date('2026-12-20T11:00:00.000Z'),
    },
    {
      id: 11,
      name: 'Event Overlap',
      startTime: new Date('2026-12-20T10:00:00.000Z'),
      endTime: new Date('2026-12-20T13:00:00.000Z'),
    },
    {
      id: 12,
      name: 'Event Siang Terpisah',
      startTime: new Date('2026-12-20T11:00:00.000Z'),
      endTime: new Date('2026-12-20T14:00:00.000Z'),
    },
  ];
  equipmentList = [
    { id: 1, name: 'Drone DJI', description: 'Drone utama', totalQuantity: 3 },
    { id: 2, name: 'Kamera Sony', description: null, totalQuantity: 2 },
  ];
  allocations = [
    {
      eventId: 10,
      equipmentId: 1,
      quantity: 2,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    },
  ];

  const formatAllocation = (row) => ({
    ...row,
    equipment: equipmentList.find((eq) => eq.id === row.equipmentId),
  });

  const prismaMock = {
    event: {
      findUnique: async ({ where }) => events.find((e) => e.id === where.id) ?? null,
    },
    equipment: {
      findUnique: async ({ where }) => equipmentList.find((eq) => eq.id === where.id) ?? null,
    },
    eventEquipment: {
      findMany: async ({ where }) => {
        if (where.eventId !== undefined && typeof where.eventId === 'number') {
          return allocations.filter((row) => row.eventId === where.eventId).map(formatAllocation);
        }
        return allocations.filter((row) => {
          if (row.equipmentId !== where.equipmentId) return false;
          if (where.eventId?.not === row.eventId) return false;
          const ev = events.find((e) => e.id === row.eventId);
          return ev.startTime < where.event.is.startTime.lt && ev.endTime > where.event.is.endTime.gt;
        }).map((row) => ({ ...row, event: events.find((ev) => ev.id === row.eventId) }));
      },
      upsert: async ({ where, update, create }) => {
        const key = where.eventId_equipmentId;
        const existing = allocations.find(
          (row) => row.eventId === key.eventId && row.equipmentId === key.equipmentId,
        );
        if (existing) {
          existing.quantity = update.quantity;
          return formatAllocation(existing);
        }
        const created = { ...create, createdAt: new Date() };
        allocations.push(created);
        return formatAllocation(created);
      },
      delete: async ({ where }) => {
        const key = where.eventId_equipmentId;
        const index = allocations.findIndex(
          (row) => row.eventId === key.eventId && row.equipmentId === key.equipmentId,
        );
        if (index < 0) throw Object.assign(new Error('not found'), { code: 'P2025' });
        return allocations.splice(index, 1)[0];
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

  prismaMock.$queryRaw = async (query) => {
    const [id] = query.values;
    const ev = events.find((e) => e.id === id);
    return ev ? [{ id: ev.id, startTime: ev.startTime, endTime: ev.endTime }] : [];
  };
  prismaMock.$transaction = async (callback) => callback(prismaMock);

  app = createApp({ prismaClient: prismaMock, config });
});

function authHeader(subject = '1') {
  const token = jwt.sign({}, secret, {
    subject,
    jwtid: '123e4567-e89b-42d3-a456-426614174888',
    expiresIn: '5m',
  });
  return `Bearer ${token}`;
}

describe('/api/events/:eventId/equipment', () => {
  it('lists allocated equipment for ADMIN', async () => {
    const response = await request(app)
      .get('/api/events/10/equipment')
      .set('Authorization', authHeader('1'));

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.items.length, 1);
    assert.equal(response.body.data.items[0].quantity, 2);
    assert.equal(response.body.data.items[0].equipment.name, 'Drone DJI');
  });

  it('allocates equipment and updates existing allocation without double-counting self', async () => {
    const created = await request(app)
      .post('/api/events/10/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 2, quantity: 2 });
    const updated = await request(app)
      .post('/api/events/10/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 1, quantity: 3 });

    assert.equal(created.status, 200);
    assert.equal(created.body.data.quantity, 2);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.quantity, 3);
  });

  it('rejects invalid quantity and missing event or equipment', async () => {
    const invalidQty = await request(app)
      .post('/api/events/10/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 1, quantity: 0 });
    const missingEvent = await request(app)
      .post('/api/events/999/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 1, quantity: 1 });
    const missingEquipment = await request(app)
      .post('/api/events/10/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 999, quantity: 1 });

    assert.equal(invalidQty.status, 400);
    assert.equal(invalidQty.body.error.code, 'VALIDATION_ERROR');
    assert.equal(missingEvent.status, 404);
    assert.equal(missingEvent.body.error.code, 'EVENT_NOT_FOUND');
    assert.equal(missingEquipment.status, 404);
    assert.equal(missingEquipment.body.error.code, 'EQUIPMENT_NOT_FOUND');
  });

  it('blocks overlapping allocation exceeding stock but allows non-overlapping events', async () => {
    const overlapBlocked = await request(app)
      .post('/api/events/11/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 1, quantity: 2 });
    const nonOverlapAllowed = await request(app)
      .post('/api/events/12/equipment')
      .set('Authorization', authHeader('1'))
      .send({ equipmentId: 1, quantity: 3 });

    assert.equal(overlapBlocked.status, 409);
    assert.equal(overlapBlocked.body.error.code, 'EQUIPMENT_STOCK_INSUFFICIENT');
    assert.equal(nonOverlapAllowed.status, 200);
    assert.equal(nonOverlapAllowed.body.data.quantity, 3);
  });

  it('allows partial overlaps with disjoint usage and rejects simultaneous demand above stock', async () => {
    // Existing events 10 and 12 touch at 11:00, but both overlap event 11.
    allocations.push({ eventId: 12, equipmentId: 1, quantity: 2, createdAt: new Date() });
    const allocate = (quantity) => request(app).post('/api/events/11/equipment')
      .set('Authorization', authHeader('1')).send({ equipmentId: 1, quantity });
    const allowed = await allocate(1);
    assert.equal(allowed.status, 200);
    const blocked = await allocate(2);
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'EQUIPMENT_STOCK_INSUFFICIENT');
    assert.equal(allocations.find((row) => row.eventId === 11).quantity, 1);
  });

  it('deletes an equipment allocation for ADMIN', async () => {
    const deleted = await request(app)
      .delete('/api/events/10/equipment/1')
      .set('Authorization', authHeader('1'));
    const missing = await request(app)
      .delete('/api/events/10/equipment/1')
      .set('Authorization', authHeader('1'));

    assert.equal(deleted.status, 200);
    assert.equal(allocations.length, 0);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'EVENT_EQUIPMENT_NOT_FOUND');
  });

  it('forbids ANGGOTA from allocating or deleting equipment allocations', async () => {
    const memberAuth = authHeader('2');
    const post = await request(app)
      .post('/api/events/10/equipment')
      .set('Authorization', memberAuth)
      .send({ equipmentId: 1, quantity: 1 });
    const remove = await request(app)
      .delete('/api/events/10/equipment/1')
      .set('Authorization', memberAuth);

    assert.equal(post.status, 403);
    assert.equal(post.body.error.code, 'FORBIDDEN');
    assert.equal(remove.status, 403);
    assert.equal(remove.body.error.code, 'FORBIDDEN');
  });

  it('denies management reads to ANGGOTA and unauthenticated callers', async () => {
    for (const path of ['/api/events/10/equipment']) {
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
