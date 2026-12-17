import { HttpError } from '../utils/httpError.js';

const SERIALIZABLE_OPTIONS = { isolationLevel: 'Serializable' };

const equipmentSelect = {
  id: true,
  name: true,
  description: true,
  totalQuantity: true,
  createdAt: true,
  updatedAt: true,
};

function computeMaxConcurrentUsage(allocations) {
  const points = [];
  for (const allocation of allocations) {
    const start = new Date(allocation.event.startTime).getTime();
    const end = new Date(allocation.event.endTime).getTime();
    points.push({ time: start, delta: allocation.quantity });
    points.push({ time: end, delta: -allocation.quantity });
  }

  // Process endings (-delta) before starts (+delta) at the same timestamp so adjacent events do not stack.
  points.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let current = 0;
  let max = 0;
  for (const point of points) {
    current += point.delta;
    if (current > max) max = current;
  }
  return max;
}

export function createEquipmentService({ prisma }) {
  return {
    async list({ page, limit }) {
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        prisma.equipment.findMany({
          skip,
          take: limit,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: equipmentSelect,
        }),
        prisma.equipment.count(),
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
      const equipment = await prisma.equipment.findUnique({
        where: { id },
        select: equipmentSelect,
      });
      if (!equipment) {
        throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
      }
      return equipment;
    },

    async create(input) {
      try {
        return await prisma.equipment.create({
          data: input,
          select: equipmentSelect,
        });
      } catch (error) {
        if (error?.code === 'P2002') {
          throw new HttpError(409, 'EQUIPMENT_NAME_ALREADY_EXISTS', 'Nama peralatan sudah digunakan.');
        }
        throw error;
      }
    },

    async update(id, input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.equipment.findUnique({
            where: { id },
            select: {
              id: true,
              events: {
                select: {
                  quantity: true,
                  event: { select: { startTime: true, endTime: true } },
                },
              },
            },
          });

          if (!existing) {
            throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
          }

          const maxUsage = computeMaxConcurrentUsage(existing.events);
          if (input.totalQuantity < maxUsage) {
            throw new HttpError(
              409,
              'EQUIPMENT_QUANTITY_BELOW_ALLOCATED',
              `Jumlah total (${input.totalQuantity}) tidak boleh lebih kecil dari pemakaian maksimum saat ini (${maxUsage}).`,
            );
          }

          return tx.equipment.update({
            where: { id },
            data: input,
            select: equipmentSelect,
          });
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2002') {
          throw new HttpError(409, 'EQUIPMENT_NAME_ALREADY_EXISTS', 'Nama peralatan sudah digunakan.');
        }
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
        }
        if (error?.code === 'P2034') {
          throw new HttpError(409, 'EQUIPMENT_CONCURRENT_MODIFICATION', 'Peralatan berubah bersamaan dengan permintaan ini. Coba lagi.');
        }
        throw error;
      }
    },

    async deleteById(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          const equipment = await tx.equipment.findUnique({
            where: { id },
            select: {
              id: true,
              _count: { select: { events: true } },
            },
          });

          if (!equipment) {
            throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
          }

          if (equipment._count.events > 0) {
            throw new HttpError(
              409,
              'EQUIPMENT_HAS_ALLOCATIONS',
              'Peralatan tidak dapat dihapus karena masih memiliki alokasi pada acara.',
            );
          }

          await tx.equipment.delete({ where: { id } });
          return { id };
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'EQUIPMENT_NOT_FOUND', 'Peralatan tidak ditemukan.');
        }
        if (error?.code === 'P2003') {
          throw new HttpError(
            409,
            'EQUIPMENT_HAS_ALLOCATIONS',
            'Peralatan tidak dapat dihapus karena masih memiliki alokasi pada acara.',
          );
        }
        if (error?.code === 'P2034') {
          throw new HttpError(409, 'EQUIPMENT_CONCURRENT_MODIFICATION', 'Peralatan berubah bersamaan dengan permintaan ini. Coba lagi.');
        }
        throw error;
      }
    },
  };
}
