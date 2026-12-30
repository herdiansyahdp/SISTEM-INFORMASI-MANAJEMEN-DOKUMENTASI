import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

it('lists real accounts and linked members without unsupported or sensitive fields', {
  skip: process.env.SIMDOK_ACCOUNT_LIST_DB_TEST !== '1',
}, async () => {
  let memberId;
  let userId;

  try {
    const db = new URL(process.env.DATABASE_URL);
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
      && db.pathname.endsWith('_test'),
      'Use an isolated local database with a name ending in _test.',
    );

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        identifier: process.env.SIMDOK_ADMIN_USERNAME.trim(),
        password: process.env.SIMDOK_ADMIN_PASSWORD,
      });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.data.user.role, 'ADMIN');
    const authorization = `Bearer ${adminLogin.body.data.accessToken}`;

    const suffix = randomUUID();
    const username = `list-test-${suffix}`;
    const password = randomUUID();
    const member = await prisma.member.create({
      data: { fullName: 'Account List Test', division: 'FOTOGRAFI' },
    });
    memberId = member.id;
    const user = await prisma.user.create({
      data: {
        name: member.fullName,
        username,
        email: `${username}@example.test`,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'ANGGOTA',
        memberId,
      },
    });
    userId = user.id;

    const response = await request(app)
      .get('/api/admin/accounts?page=1&limit=1')
      .set('Authorization', authorization);
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const { items, pagination } = response.body.data;
    const total = await prisma.user.count({ where: { role: { in: ['ADMIN', 'ANGGOTA'] } } });

    assert.deepEqual(pagination, { page: 1, limit: 1, total, totalPages: total });
    assert.equal(items.length, 1);
    assert.equal(items[0].id, userId);
    assert.equal(items[0].member.id, memberId);
    assert.equal(items[0].member.fullName, member.fullName);
    assert.equal(items[0].member.division, 'FOTOGRAFI');
    assert.equal(items[0].member.status, 'KOSONG');
    assert.equal(items[0].member.hasActiveAccount, true);
    assert.equal(items[0].member.upcomingAssignmentsCount, 0);
    assert.equal('phone' in items[0].member, false);
    assert.equal('assignments' in items[0].member, false);
    assert.equal('passwordHash' in items[0], false);
    assert.equal('password' in items[0], false);

    // The next page has a separate row and preserves the total.
    const adminPage = await request(app)
      .get('/api/admin/accounts?page=2&limit=1')
      .set('Authorization', authorization);
    assert.equal(adminPage.status, 200);
    assert.equal(adminPage.body.data.pagination.page, 2);
    assert.equal(adminPage.body.data.pagination.total, total);
    assert.equal(adminPage.body.data.items.length, 1);
    assert.notEqual(adminPage.body.data.items[0].id, userId);

    const memberLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: username, password });
    assert.equal(memberLogin.status, 200);
    assert.equal(memberLogin.body.data.user.role, 'ANGGOTA');

    const forbidden = await request(app)
      .get('/api/admin/accounts')
      .set('Authorization', `Bearer ${memberLogin.body.data.accessToken}`);
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');
  } finally {
    try {
      if (userId !== undefined) {
        await prisma.user.delete({ where: { id: userId } });
      }
    } finally {
      try {
        if (memberId !== undefined) {
          await prisma.member.delete({ where: { id: memberId } });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  }
});
