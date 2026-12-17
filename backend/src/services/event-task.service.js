
import { HttpError } from '../utils/httpError.js';
import { lockEventRow } from '../utils/transactionLocks.js';

const SERIALIZABLE_OPTIONS = { isolationLevel: 'Serializable' };

const eventTaskSelect = {
  id: true,
  eventId: true,
  serviceId: true,
  requiredMemberCount: true,
  roleNote: true,
  staffingDeadline: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  service: {
    select: {
      id: true,
      name: true,
    },
  },
  event: {
    select: {
      id: true,
      name: true,
      startTime: true,
      endTime: true,
    },
  },
};

function mapDatabaseError(error) {
  if (error?.code === 'P2034') {
    throw new HttpError(
      409,
      'EVENT_TASK_CONCURRENT_MODIFICATION',
      'Tugas acara berubah bersamaan dengan permintaan ini. Coba lagi.',
    );
  }

  if (error?.code === 'P2003') {
    throw new HttpError(
      409,
      'EVENT_TASK_HAS_DEPENDENCIES',
      'Tugas acara masih memiliki data yang terkait.',
    );
  }

  throw error;
}

async function ensureServiceBelongsToEvent(tx, eventId, serviceId) {
  const relation = await tx.eventService.findUnique({
    where: {
      eventId_serviceId: { eventId, serviceId },
    },
    select: { eventId: true },
  });

  if (!relation) {
    throw new HttpError(
      422,
      'SERVICE_NOT_ATTACHED_TO_EVENT',
      'Service tidak terdaftar pada acara tersebut.',
    );
  }
}

export function createEventTaskService({ prisma }) {
  return {
    async list({ eventId, page, limit }) {
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: { id: true },
      });

      if (!event) {
        throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
      }

      const skip = (page - 1) * limit;

      const [items, total] = await Promise.all([
        prisma.eventTask.findMany({
          where: { eventId },
          skip,
          take: limit,
          orderBy: { id: 'asc' },
          select: eventTaskSelect,
        }),
        prisma.eventTask.count({ where: { eventId } }),
      ]);

      return {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    async getById(id) {
      const eventTask = await prisma.eventTask.findUnique({
        where: { id },
        select: eventTaskSelect,
      });

      if (!eventTask) {
        throw new HttpError(404, 'EVENT_TASK_NOT_FOUND', 'Tugas acara tidak ditemukan.');
      }

      return eventTask;
    },

    async create(input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const event = await lockEventRow(tx, input.eventId);

          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          await ensureServiceBelongsToEvent(
            tx,
            input.eventId,
            input.serviceId,
          );

          return tx.eventTask.create({
            data: {
              eventId: input.eventId,
              serviceId: input.serviceId,
              requiredMemberCount: input.requiredMemberCount,
              roleNote: input.roleNote ?? null,
            },
            select: eventTaskSelect,
          });
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        mapDatabaseError(error);
      }
    },

    async update(id, input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.eventTask.findUnique({
            where: { id },
            select: { id: true, eventId: true },
          });

          if (!existing) {
            throw new HttpError(
              404,
              'EVENT_TASK_NOT_FOUND',
              'Tugas acara tidak ditemukan.',
            );
          }

          const event = await lockEventRow(tx, existing.eventId);

          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const current = await tx.eventTask.findUnique({
            where: { id },
            select: { id: true },
          });

          if (!current) {
            throw new HttpError(
              404,
              'EVENT_TASK_NOT_FOUND',
              'Tugas acara tidak ditemukan.',
            );
          }

          if (input.serviceId !== undefined) {
            await ensureServiceBelongsToEvent(
              tx,
              existing.eventId,
              input.serviceId,
            );
          }

          return tx.eventTask.update({
            where: { id },
            data: input,
            select: eventTaskSelect,
          });
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        mapDatabaseError(error);
      }
    },

    async deleteById(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.eventTask.findUnique({
            where: { id },
            select: { id: true, eventId: true },
          });

          if (!existing) {
            throw new HttpError(
              404,
              'EVENT_TASK_NOT_FOUND',
              'Tugas acara tidak ditemukan.',
            );
          }

          const event = await lockEventRow(tx, existing.eventId);

          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const current = await tx.eventTask.findUnique({
            where: { id },
            select: {
              id: true,
              _count: { select: { assignments: true } },
            },
          });

          if (!current) {
            throw new HttpError(
              404,
              'EVENT_TASK_NOT_FOUND',
              'Tugas acara tidak ditemukan.',
            );
          }

          if (current._count.assignments > 0) {
            throw new HttpError(
              409,
              'EVENT_TASK_HAS_ASSIGNMENTS',
              'Tugas acara tidak dapat dihapus karena masih memiliki penugasan anggota.',
            );
          }

          await tx.eventTask.delete({ where: { id } });

          return { id };
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        mapDatabaseError(error);
      }
    },
  };
}
