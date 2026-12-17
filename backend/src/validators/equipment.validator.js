import { z } from 'zod';

const PRISMA_INT_MAX = 2_147_483_647;

export const equipmentInputSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(65_535)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 65_535, {
      message: 'Deskripsi melebihi kapasitas kolom.',
    })
    .nullable()
    .optional(),
  totalQuantity: z.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const equipmentIdSchema = z.object({
  id: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const equipmentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PRISMA_INT_MAX).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(({ page, limit }) => (page - 1) * limit <= PRISMA_INT_MAX, {
  path: ['page'],
  message: 'Nomor halaman berada di luar rentang yang didukung.',
});
