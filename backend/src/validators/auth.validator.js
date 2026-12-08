
import { z } from 'zod';

const passwordByteLimit = (value) => (
  Buffer.byteLength(value, 'utf8') <= 72
);

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(191),
  password: z.string().min(1).refine(passwordByteLimit, {
    message: 'Password melebihi batas yang didukung bcrypt.',
  }),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).refine(passwordByteLimit, {
    message: 'Password saat ini melebihi batas yang didukung bcrypt.',
  }),
  newPassword: z.string().min(8, {
    message: 'Password baru minimal 8 karakter.',
  }).refine(passwordByteLimit, {
    message: 'Password baru melebihi batas 72 byte UTF-8.',
  }),
}).strict();
