import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';

const fixture = { memberId: null, eventIds: [] };
const tokenId = randomUUID();
const enabled = process.env.SIMDOK_ASSIGNMENT_RACE_DB_TEST === '1';
let verifiedDatabase = false;
let authorization;

before(async () => {
  if (!enabled) return;
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) && db.pathname.endsWith('_test'), 'Use an isolated local database ending in _test.');
  verifiedDatabase = true;
  const username = process.env.SIMDOK_ADMIN_USERNAME?.trim();
  assert.ok(username, 'SIMDOK_ADMIN_USERNAME must be configured for the database concurrency test');
  const admin = await prisma.user.findUnique({ where: { username }, select: { id: true, sessionVersion: true } });
  assert.ok(admin, 'configured administrator must exist in the database');

  authorization = `Bearer ${jwt.sign({ sv: admin.sessionVersion }, env.JWT_SECRET, {
    subject: String(admin.id),
    jwtid: tokenId,
    expiresIn: '5m',
  })}`;

  const suffix = randomUUID();
  const member = await prisma.member.create({
    data: { fullName: `Assignment Race ${suffix}`, division: 'FOTOGRAFI' },
    select: { id: true },
  });
  fixture.memberId = member.id;

  const start = Date.now() + 24 * 60 * 60 * 1000;
  const firstEvent = await prisma.event.create({
    data: {
      name: `Assignment Race A ${suffix}`,
      startTime: new Date(start),
      endTime: new Date(start + 2 * 60 * 60 * 1000),
    },
    select: { id: true },
  });
  fixture.eventIds.push(firstEvent.id);

  const secondEvent = await prisma.event.create({
    data: {
      name: `Assignment Race B ${suffix}`,
      startTime: new Date(start + 60 * 60 * 1000),
      endTime: new Date(start + 3 * 60 * 60 * 1000),
    },
    select: { id: true },
  });
  fixture.eventIds.push(secondEvent.id);
});

after(async () => {
  if (!verifiedDatabase) return;
  const cleanupErrors = [];
  const attemptCleanup = async (cleanup) => {
    try {
      await cleanup();
    } catch (error) {
      cleanupErrors.push(error);
    }
  };

  try {
    if (fixture.memberId !== null) {
      await attemptCleanup(() => prisma.assignment.deleteMany({ where: { memberId: fixture.memberId } }));
      await attemptCleanup(() => prisma.member.delete({ where: { id: fixture.memberId } }));
    }
    for (const eventId of fixture.eventIds) {
      await attemptCleanup(() => prisma.event.delete({ where: { id: eventId } }));
    }
  } finally {
    await attemptCleanup(() => prisma.$disconnect());
  }

  if (cleanupErrors.length > 0) {
    throw new AggregateError(cleanupErrors, 'Failed to clean up one or more Assignment integration test fixtures.');
  }
});

it('serializes concurrent overlapping assignments for the same member in the database', { skip: !enabled }, async () => {
  const [first, second] = await Promise.all(fixture.eventIds.map((eventId) => request(app)
    .post('/api/assignments')
    .set('Authorization', authorization)
    .send({ memberId: fixture.memberId, eventId })));

  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  const conflict = first.status === 409 ? first : second;
  assert.ok([
    'ASSIGNMENT_SCHEDULE_CONFLICT',
    'ASSIGNMENT_CONCURRENT_MODIFICATION',
  ].includes(conflict.body.error.code));

  const stored = await prisma.assignment.findMany({
    where: { memberId: fixture.memberId },
    select: { id: true, eventId: true },
  });
  assert.equal(stored.length, 1);
});
