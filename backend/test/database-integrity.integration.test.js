import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { target, verifyDemo } from '../test-support/database-integrity.js';

async function checkDatabase(tx, expected) {
  const [row] = await tx.$queryRaw`SELECT DATABASE() AS dbName`;
  assert.equal(row.dbName, expected);
}

async function readDemo(tx) {
  const users = await tx.user.findMany({
    where: { role: 'ANGGOTA' },
    select: { username: true, role: true, member: { select: { id: true, fullName: true, division: true } } },
  });
  const events = await tx.event.findMany({
    where: { name: { startsWith: '[DB04]' } },
    select: {
      name: true, startTime: true, endTime: true,
      services: { select: { service: { select: { name: true } } } },
      assignments: { select: { memberId: true } },
      equipment: { select: { quantity: true, equipment: { select: { name: true } } } },
    },
  });
  const equipment = await tx.equipment.findMany({ select: { name: true, totalQuantity: true } });
  verifyDemo({ users, events, equipment });
}

async function probe(db, name, code) {
  const marker = 'DB05-' + randomUUID();
  const rollback = new Error('Rollback DB-05');
  await assert.rejects(db.$transaction(async tx => {
    await checkDatabase(tx, name);
    const event = await tx.event.create({ data: {
      name: marker, startTime: new Date(), endTime: new Date(Date.now() + 3600000),
    } });
    const member = await tx.member.create({ data: { fullName: marker, division: 'LED' } });
    const data = { eventId: event.id, memberId: member.id };
    await tx.assignment.create({ data });
    if (code === 'P2003') {
      assert.equal(await tx.member.findUnique({ where: { id: -1 } }), null);
      data.memberId = -1;
    }
    await assert.rejects(async () => tx.assignment.create({ data }), { code });
    throw rollback;
  }), err => err === rollback);
  assert.equal(await db.event.count({ where: { name: marker } }), 0);
  assert.equal(await db.member.count({ where: { fullName: marker } }), 0);
}

const mode = process.env.SIMDOK_DB05_MODE;
test('DB-05 integritas database lokal', { skip: !mode }, async t => {
  const name = target(process.env);
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  try {
    if (mode === 'read') {
      await db.$transaction(async tx => {
        await checkDatabase(tx, name);
        await readDemo(tx);
      });
      t.diagnostic('15 akun, 10 kegiatan, 20 penugasan, 10 relasi layanan dan 20 alokasi sesuai seed');
    } else {
      await t.test('P2002 penugasan ganda dan rollback', () => probe(db, name, 'P2002'));
      await t.test('P2003 anggota tidak ada dan rollback', () => probe(db, name, 'P2003'));
    }
  } finally {
    await db.$disconnect();
  }
});
