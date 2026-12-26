import { HttpError } from '../utils/httpError.js';
import { lockEventRow } from '../utils/transactionLocks.js';

const eventSelect = {
  id: true,
  name: true,
  description: true,
  startTime: true,
  endTime: true,
  createdAt: true,
  updatedAt: true,
  services: {
    select: {
      service: { select: { id: true, name: true } },
    },
  },
};
const SERIALIZABLE_OPTIONS = { isolationLevel: 'Serializable' };

function formatEvent(event) {
  return {
    ...event,
    services: event.services.map(({ service }) => service),
  };
}

export function createEventService({ prisma }) {
  return {
    async list({ page, limit }) {
      const skip = (page - 1) * limit;
      const [events, total] = await Promise.all([
        prisma.event.findMany({
          skip,
          take: limit,
          orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
          select: eventSelect,
        }),
        prisma.event.count(),
      ]);
      return {
        items: events.map(formatEvent),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    async getById(id) {
      const event = await prisma.event.findUnique({
        where: { id },
        select: eventSelect,
      });
      if (!event) {
        throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
      }
      return formatEvent(event);
    },

    async create(input) {
      const services = await prisma.service.findMany({
        where: { id: { in: input.serviceIds } },
        select: { id: true },
      });
      if (services.length !== input.serviceIds.length) {
        throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Satu atau lebih service tidak ditemukan.');
      }

      let event;
      try {
        event = await prisma.event.create({
          data: {
            name: input.name,
            description: input.description,
            startTime: new Date(input.startTime),
            endTime: new Date(input.endTime),
            services: {
              create: input.serviceIds.map((serviceId) => ({
                service: { connect: { id: serviceId } },
              })),
            },
          },
          select: eventSelect,
        });
      } catch (error) {
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Satu atau lebih service tidak ditemukan.');
        }
        throw error;
      }
      return formatEvent(event);
    },

    async update(id, input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const lockedEvent = await lockEventRow(tx, id);
          if (!lockedEvent) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const current = await tx.event.findUnique({
            where: { id },
            select: {
              id: true,
              _count: { select: { assignments: true, equipment: true } },
            },
          });
          if (!current) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const startTime = new Date(input.startTime);
          const endTime = new Date(input.endTime);
          const scheduleChanged = startTime.getTime() !== lockedEvent.startTime.getTime()
            || endTime.getTime() !== lockedEvent.endTime.getTime();
          if (scheduleChanged && (current._count.assignments > 0 || current._count.equipment > 0)) {
            throw new HttpError(
              409,
              'EVENT_SCHEDULE_LOCKED',
              'Jadwal acara tidak dapat diubah selama masih memiliki penugasan atau alokasi peralatan.',
            );
          }

          const services = await tx.service.findMany({
            where: { id: { in: input.serviceIds } },
            select: { id: true },
          });
          if (services.length !== input.serviceIds.length) {
            throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Satu atau lebih service tidak ditemukan.');
          }

          await tx.eventService.deleteMany({ where: { eventId: id } });
          await tx.event.update({
            where: { id },
            data: {
              name: input.name,
              description: input.description,
              startTime,
              endTime,
            },
            select: { id: true },
          });
          await tx.eventService.createMany({
            data: input.serviceIds.map((serviceId) => ({ eventId: id, serviceId })),
          });

          const updatedEvent = await tx.event.findUnique({
            where: { id },
            select: eventSelect,
          });
          if (!updatedEvent) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }
          return formatEvent(updatedEvent);
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2003') {
          throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Satu atau lebih service tidak ditemukan.');
        }
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
        }
        if (error?.code === 'P2034') {
          throw new HttpError(409, 'EVENT_CONCURRENT_MODIFICATION', 'Acara berubah bersamaan dengan permintaan ini. Coba lagi.');
        }
        throw error;
      }
    },

    async deleteById(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          const lockedEvent = await lockEventRow(tx, id);
          if (!lockedEvent) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const event = await tx.event.findUnique({
            where: { id },
            select: {
              id: true,
              _count: { select: { assignments: true, equipment: true, tasks: true } },
            },
          });
          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }
          if (event._count.assignments > 0 || event._count.equipment > 0 || event._count.tasks > 0) {
            throw new HttpError(
              409,
              'EVENT_HAS_DEPENDENCIES',
              'Acara tidak dapat dihapus selama masih memiliki penugasan, alokasi peralatan, atau pekerjaan terkait.',
            );
          }

          await tx.event.delete({ where: { id } });
          return { id };
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2003') {
          throw new HttpError(409, 'EVENT_HAS_DEPENDENCIES', 'Acara tidak dapat dihapus selama masih memiliki penugasan, alokasi peralatan, atau pekerjaan terkait.');
        }
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
        }
        if (error?.code === 'P2034') {
          throw new HttpError(409, 'EVENT_CONCURRENT_MODIFICATION', 'Acara berubah bersamaan dengan permintaan ini. Coba lagi.');
        }
        throw error;
      }
    },
  };
}
