import { Prisma } from '@prisma/client';

export async function lockMemberRows(tx, memberIds) {
  const ids = [...new Set(memberIds)].sort((left, right) => left - right);
  const lockedIds = [];

  for (const id of ids) {
    const rows = await tx.$queryRaw(Prisma.sql`
      SELECT id
      FROM members
      WHERE id = ${id}
      FOR UPDATE
    `);
    if (rows.length > 0) lockedIds.push(Number(rows[0].id));
  }

  return lockedIds;
}

export async function lockEventRow(tx, eventId) {
  const rows = await tx.$queryRaw(Prisma.sql`
    SELECT id, start_time AS startTime, end_time AS endTime
    FROM events
    WHERE id = ${eventId}
    FOR UPDATE
  `);
  return rows[0] ?? null;
}
