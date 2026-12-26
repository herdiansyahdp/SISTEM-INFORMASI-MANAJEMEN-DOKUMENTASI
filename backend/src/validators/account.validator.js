
import { z } from 'zod';

const passwordSchema = z.string().min(8).refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  { message: 'Password melebihi batas 72 byte UTF-8.' },
);

export const createAccountSchema = z.object({
  memberId: z.coerce.number().int().min(1).max(2_147_483_647),
  username: z.string().trim().min(3).max(50),
  email: z.string().trim().email().max(191),
  password: passwordSchema,
}).strict();

export const accountListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(2_147_483_647).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(
  ({ page, limit }) => (page - 1) * limit <= 2_147_483_647,
  {
    path: ['page'],
    message: 'Nomor halaman berada di luar rentang yang didukung.',
  },
);

export const accountIdParamSchema = z.object({
  id: z.coerce.number().int().min(1).max(2_147_483_647),
}).strict();

export const updateAccountSchema = z.object({
  isActive: z.boolean().optional(),
  newPassword: passwordSchema.optional(),
}).strict().refine(
  (data) => (
    data.isActive !== undefined ||
    data.newPassword !== undefined
  ),
  {
    message: 'Minimal satu field perubahan akun harus dikirim.',
  },
);
