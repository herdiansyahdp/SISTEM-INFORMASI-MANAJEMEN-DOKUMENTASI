import { HttpError } from '../utils/httpError.js';

const SERIALIZABLE_OPTIONS = { isolationLevel: 'Serializable' };

function memberSelect(now) {
  return {
    id: true,
    fullName: true,
    division: true,
    createdAt: true,
    updatedAt: true,
    assignments: {
      where: { event: { is: { endTime: { gt: now } } } },
      select: {
        event: { select: { startTime: true, endTime: true } },
      },
    },
  };
}

function getStatus(assignments, now) {
  const events = assignments.map(({ event }) => event);
  if (events.some(({ startTime, endTime }) => startTime <= now && now < endTime)) {
    return 'BERTUGAS';
  }
  if (events.some(({ startTime }) => startTime > now)) {
    return 'AKAN_BERTUGAS';
  }
  return 'KOSONG';
}

function formatMember(member, now) {
  const { assignments, ...data } = member;
  return { ...data, status: getStatus(assignments, now) };
}

export function createMemberService({ prisma, clock = () => new Date() }) {
  return {
    async list({ page, limit }) {
      const now = clock();
      const skip = (page - 1) * limit;
      const [members, total] = await Promise.all([
        prisma.member.findMany({
          skip,
          take: limit,
          orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
          select: memberSelect(now),
        }),
        prisma.member.count(),
      ]);
      return {
        items: members.map((member) => formatMember(member, now)),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    async getById(id) {
      const now = clock();
      const member = await prisma.member.findUnique({
        where: { id },
        select: memberSelect(now),
      });
      if (!member) {
        throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
      }
      return formatMember(member, now);
    },

    async create(input) {
      const now = clock();
      const member = await prisma.member.create({
        data: input,
        select: memberSelect(now),
      });
      return formatMember(member, now);
    },

    async update(id, input) {
      const now = clock();
      try {
        const member = await prisma.member.update({
          where: { id },
          data: input,
          select: memberSelect(now),
        });
        return formatMember(member, now);
      } catch (error) {
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
        }
        throw error;
      }
    },

    async deleteById(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          const member = await tx.member.findUnique({
            where: { id },
            select: {
              id: true,
              _count: { select: { assignments: true } },
              user: { select: { id: true } },
            },
          });
          if (!member) {
            throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
          }
          if (member._count.assignments > 0) {
            throw new HttpError(
              409,
              'MEMBER_HAS_ASSIGNMENTS',
              'Anggota tidak dapat dihapus karena masih memiliki riwayat penugasan.',
            );
          }

          if (member.user) {
            throw new HttpError(409, 'MEMBER_HAS_DEPENDENCIES', 'Anggota tidak dapat dihapus karena masih memiliki akun atau relasi data.');
          }

          await tx.member.delete({ where: { id } });
          return { id };
        }, SERIALIZABLE_OPTIONS);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error?.code === 'P2003') {
          throw new HttpError(409, 'MEMBER_HAS_DEPENDENCIES', 'Anggota tidak dapat dihapus karena masih memiliki akun atau relasi data.');
        }
        if (error?.code === 'P2025') {
          throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
        }
        if (error?.code === 'P2034') {
          throw new HttpError(409, 'MEMBER_CONCURRENT_MODIFICATION', 'Anggota berubah bersamaan dengan permintaan ini. Coba lagi.');
        }
        throw error;
      }
    },
  };
}
