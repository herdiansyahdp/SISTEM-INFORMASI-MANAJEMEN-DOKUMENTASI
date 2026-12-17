
import { z } from 'zod';

const PRISMA_INT_MAX = 2_147_483_647;

export const eventTaskIdSchema = z.object({
  id: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
}).strict();

export const eventTaskListQuerySchema = z.object({
  eventId: z.coerce.number().int().min(1).max(PRISMA_INT_MAX),
  page: z.coerce.number().int().min(1).max(PRISMA_INT_MAX).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(
  ({ page, limit }) => (page - 1) * limit <= PRISMA_INT_MAX,
  {
    path: ['page'],
    message: 'Nomor halaman berada di luar rentang yang didukung.',
  },
);

const eventTaskFields = z.object({
  eventId: z.number().int().min(1).max(PRISMA_INT_MAX),
  serviceId: z.number().int().min(1).max(PRISMA_INT_MAX),
  requiredMemberCount: z.number().int().min(1).max(PRISMA_INT_MAX),
  roleNote: z.string().trim().max(255).nullable().optional(),
});

export const createEventTaskSchema = eventTaskFields.strict();

export const updateEventTaskSchema = eventTaskFields
  .omit({ eventId: true })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  });
