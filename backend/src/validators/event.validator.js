import { z } from 'zod';

const PRISMA_INT_MAX = 2_147_483_647;

const eventFields = z.object({
  name: z.string().trim().min(1).max(191),
  description: z.string().trim().max(65_535)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 65_535, {
      message: 'Deskripsi melebihi kapasitas kolom.',
    }).nullable(),
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  serviceIds: z.array(z.number().int().min(1).max(PRISMA_INT_MAX)).min(1)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Service tidak boleh duplikat.',
    }),
});

function withValidTimeRange(schema) {
  return schema.strict().refine(({ startTime, endTime }) => Date.parse(endTime) > Date.parse(startTime), {
    path: ['endTime'],
    message: 'Waktu selesai harus setelah waktu mulai.',
  });
}

export const createEventSchema = withValidTimeRange(eventFields.extend({
  description: eventFields.shape.description.optional(),
}));

export const updateEventSchema = withValidTimeRange(eventFields);

export const eventIdSchema = z.object({
  id: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const eventListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PRISMA_INT_MAX).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(({ page, limit }) => (page - 1) * limit <= PRISMA_INT_MAX, {
  path: ['page'],
  message: 'Nomor halaman berada di luar rentang yang didukung.',
});
