import { HttpError } from '../utils/httpError.js';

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
  };
}
