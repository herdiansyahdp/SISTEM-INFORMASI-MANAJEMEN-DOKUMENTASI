import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/httpError.js';
import { lockEventRow, lockMemberRows } from '../utils/transactionLocks.js';

const assignmentSelect = {
  id: true,
  memberId: true,
  eventId: true,
  createdAt: true,
  updatedAt: true,
  member: { select: { id: true, fullName: true, division: true } },
  event: { select: { id: true, name: true, startTime: true, endTime: true } },
};
const TRANSACTION_OPTIONS = { isolationLevel: 'ReadCommitted' };

function notFound(code, message) {
  return new HttpError(404, code, message);
}

function conflict(code, message) {
  return new HttpError(409, code, message);
}

async function assertNoDuplicate(tx, { memberId, eventId, excludeId }) {
  const duplicate = await tx.assignment.findUnique({
    where: { eventId_memberId: { eventId, memberId } },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== excludeId) {
    throw conflict('ASSIGNMENT_ALREADY_EXISTS', 'Anggota sudah ditugaskan pada acara ini.');
  }
}

async function assertNoOverlap(tx, { memberId, eventId, excludeId, startTime, endTime }) {
  const overlap = await tx.assignment.findFirst({
    where: {
      memberId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      event: {
        is: {
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      },
    },
    select: { id: true, eventId: true },
  });
  if (overlap) {
    throw conflict('ASSIGNMENT_SCHEDULE_CONFLICT', 'Jadwal anggota bertumpang tindih dengan penugasan lain.');
  }
}

function mapTransactionError(error) {
  if (error instanceof HttpError) throw error;
  if (error?.code === 'P2002') {
    throw conflict('ASSIGNMENT_ALREADY_EXISTS', 'Anggota sudah ditugaskan pada acara ini.');
  }
  if (error?.code === 'P2034') {
    throw conflict('ASSIGNMENT_CONCURRENT_MODIFICATION', 'Penugasan berubah bersamaan dengan permintaan ini. Coba lagi.');
  }
  if (error?.code === 'P2025') {
    throw notFound('ASSIGNMENT_NOT_FOUND', 'Penugasan tidak ditemukan.');
  }
  throw error;
}

export function createAssignmentService({ prisma }) {
  return {
    async list({ page, limit }) {
      const skip = (page - 1) * limit;
      const [assignments, total] = await Promise.all([
        prisma.assignment.findMany({
          skip,
          take: limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: assignmentSelect,
        }),
        prisma.assignment.count(),
      ]);
      return {
        items: assignments,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    async getById(id) {
      const assignment = await prisma.assignment.findUnique({
        where: { id },
        select: assignmentSelect,
      });
      if (!assignment) throw notFound('ASSIGNMENT_NOT_FOUND', 'Penugasan tidak ditemukan.');
      return assignment;
    },

    async create(input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const lockedMembers = await lockMemberRows(tx, [input.memberId]);
          if (!lockedMembers.includes(input.memberId)) {
            throw notFound('MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
          }

          const event = await lockEventRow(tx, input.eventId);
          if (!event) throw notFound('EVENT_NOT_FOUND', 'Acara tidak ditemukan.');

          await assertNoDuplicate(tx, input);
          await assertNoOverlap(tx, {
            ...input,
            startTime: event.startTime,
            endTime: event.endTime,
          });

          return tx.assignment.create({
            data: input,
            select: assignmentSelect,
          });
        }, TRANSACTION_OPTIONS);
      } catch (error) {
        mapTransactionError(error);
      }
    },

    async update(id, input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const initial = await tx.assignment.findUnique({
            where: { id },
            select: { id: true, memberId: true },
          });
          if (!initial) throw notFound('ASSIGNMENT_NOT_FOUND', 'Penugasan tidak ditemukan.');

          const lockedMembers = await lockMemberRows(tx, [initial.memberId, input.memberId]);
          if (!lockedMembers.includes(input.memberId)) {
            throw notFound('MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
          }

          const event = await lockEventRow(tx, input.eventId);
          if (!event) throw notFound('EVENT_NOT_FOUND', 'Acara tidak ditemukan.');

          const currentRows = await tx.$queryRaw(Prisma.sql`
            SELECT id, member_id AS memberId
            FROM assignments
            WHERE id = ${id}
            FOR UPDATE
          `);
          const current = currentRows[0];
          if (!current) throw notFound('ASSIGNMENT_NOT_FOUND', 'Penugasan tidak ditemukan.');
          if (Number(current.memberId) !== initial.memberId) {
            throw conflict('ASSIGNMENT_CONCURRENT_MODIFICATION', 'Penugasan berubah bersamaan dengan permintaan ini. Coba lagi.');
          }

          await assertNoDuplicate(tx, { ...input, excludeId: id });
          await assertNoOverlap(tx, {
            ...input,
            excludeId: id,
            startTime: event.startTime,
            endTime: event.endTime,
          });

          return tx.assignment.update({
            where: { id },
            data: input,
            select: assignmentSelect,
          });
        }, TRANSACTION_OPTIONS);
      } catch (error) {
        mapTransactionError(error);
      }
    },

    async deleteById(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          await tx.assignment.delete({ where: { id } });
          return { id };
        }, TRANSACTION_OPTIONS);
      } catch (error) {
        if (error?.code === 'P2003') {
          throw conflict('ASSIGNMENT_HAS_HISTORY', 'Penugasan tidak dapat dihapus karena masih memiliki riwayat status.');
        }
        mapTransactionError(error);
      }
    },
  };
}
