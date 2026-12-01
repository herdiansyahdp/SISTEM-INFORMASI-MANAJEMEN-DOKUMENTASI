import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(191),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password melebihi batas yang didukung bcrypt.',
  }),
}).strict();
