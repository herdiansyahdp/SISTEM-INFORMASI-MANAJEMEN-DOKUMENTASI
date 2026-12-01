import { z } from 'zod';

const PRISMA_INT_MAX = 2_147_483_647;

export const assignmentInputSchema = z.object({
  memberId: z.number().int().min(1).max(PRISMA_INT_MAX),
  eventId: z.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const assignmentIdSchema = z.object({
  id: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const assignmentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PRISMA_INT_MAX).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(({ page, limit }) => (page - 1) * limit <= PRISMA_INT_MAX, {
  path: ['page'],
  message: 'Nomor halaman berada di luar rentang yang didukung.',
});
