import { z } from 'zod';
import { Division } from '@prisma/client';

const PRISMA_INT_MAX = 2_147_483_647;

export const memberInputSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  division: z.enum(Division),
}).strict();

export const memberIdSchema = z.object({
  id: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const memberListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PRISMA_INT_MAX).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(({ page, limit }) => (page - 1) * limit <= PRISMA_INT_MAX, {
  path: ['page'],
  message: 'Nomor halaman berada di luar rentang yang didukung.',
});
