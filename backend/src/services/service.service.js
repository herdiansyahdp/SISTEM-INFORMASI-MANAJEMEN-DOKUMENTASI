export function createServiceService({ prisma }) {
  return {
    async list() {
      const items = await prisma.service.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, name: true },
      });
      return { items };
    },
  };
}
