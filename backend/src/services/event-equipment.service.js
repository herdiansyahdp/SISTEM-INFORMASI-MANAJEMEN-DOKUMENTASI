import { HttpError } from '../utils/httpError.js';
import { lockEventRow } from '../utils/transactionLocks.js';
import { computeMaxConcurrentUsage } from '../utils/equipmentUsage.js';

const SERIALIZABLE_OPTIONS = { isolationLevel: 'Serializable' };

const allocationSelect = {
  eventId: true,
  equipmentId: true,
  quantity: true,
  createdAt: true,
  equipment: {
    select: {
      id: true,
      name: true,
      description: true,
      totalQuantity: true,
    },
  },
};

export function createEventEquipmentService({ prisma }) {
  return {
    async listByEvent(eventId) {
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: { id: true },
      });
      if (!event) {
        throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
      }

      const items = await prisma.eventEquipment.findMany({
        where: { eventId },
        orderBy: { equipment: { name: 'asc' } },
        select: allocationSelect,
      });

      return { items };
    },

    async allocate(eventId, { equipmentId, quantity }) {
      try {
        return await prisma.$transaction(async (tx) => {
          const event = await lockEventRow(tx, eventId);
          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          const equipment = await tx.equipment.findUnique({
            where: { id: equipmentId },
            select: { id: true, totalQuantity: true },
          });
          if (!equipment) {
            throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
          }

          const overlapping = await tx.eventEquipment.findMany({
            where: {
              equipmentId,
              eventId: { not: eventId },
              event: {
                is: {
                  startTime: { lt: event.endTime },
                  endTime: { gt: event.startTime },
                },
              },
            },
            select: { quantity: true, event: { select: { startTime: true, endTime: true } } },
          });

          const usedByOtherEvents = computeMaxConcurrentUsage(overlapping, event);
          if (usedByOtherEvents + quantity > equipment.totalQuantity) {
            throw new HttpError(
              409,
              'EQUIPMENT_STOCK_INSUFFICIENT',
              'Stok peralatan tidak mencukupi pada jadwal acara ini.',
            );
          }

          return tx.eventEquipment.upsert({
            where: { eventId_equipmentId: { eventId, equipmentId } },
            update: { quantity },
            create: { eventId, equipmentId, quantity },
            select: allocationSelect,
          });
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2034') {
          throw new HttpError(
            409,
            'EVENT_EQUIPMENT_CONCURRENT_MODIFICATION',
            'Alokasi peralatan berubah bersamaan dengan permintaan ini. Coba lagi.',
          );
        }
        throw error;
      }
    },

    async remove(eventId, equipmentId) {
      try {
        return await prisma.$transaction(async (tx) => {
          const event = await lockEventRow(tx, eventId);
          if (!event) {
            throw new HttpError(404, 'EVENT_NOT_FOUND', 'Acara tidak ditemukan.');
          }

          await tx.eventEquipment.delete({
            where: { eventId_equipmentId: { eventId, equipmentId } },
          });

          return { eventId, equipmentId };
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'EVENT_EQUIPMENT_NOT_FOUND', 'Alokasi peralatan pada acara ini tidak ditemukan.');
        }
        if (error?.code === 'P2034') {
          throw new HttpError(
            409,
            'EVENT_EQUIPMENT_CONCURRENT_MODIFICATION',
            'Alokasi peralatan berubah bersamaan dengan permintaan ini. Coba lagi.',
          );
        }
        throw error;
      }
    },
  };
}
