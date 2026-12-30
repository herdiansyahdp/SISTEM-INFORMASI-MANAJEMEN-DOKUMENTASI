import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  DATABASE_URL: z.string().trim().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/).default('8h'),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .max(86400000)
    .default(900000),

  LOGIN_RATE_LIMIT_MAX: z.coerce
    .number()
    .int()
    .positive()
    .max(100)
    .default(5),
  CORS_ORIGIN: z.string()
    .trim()
    .min(1)
    .transform((value) =>
      value.split(',').map((origin) => origin.trim())
    )
    .pipe(
      z.array(
        z.string().refine((origin) => {
          try {
            const url = new URL(origin);

            return (
              ['http:', 'https:'].includes(url.protocol) &&
              url.origin === origin &&
              !url.hostname.includes('*')
            );
          } catch {
            return false;
          }
        }, 'Origin CORS tidak valid')
      ).min(1)
    ),
}).refine(({ NODE_ENV, CORS_ORIGIN }) => {
  if (NODE_ENV !== 'production' || !Array.isArray(CORS_ORIGIN)) {
    return true;
  }

  return CORS_ORIGIN.every((origin) =>
    origin.startsWith('https://')
  );
}, {
  path: ['CORS_ORIGIN'],
  message: 'Semua origin production wajib menggunakan HTTPS.',
});

export function parseEnv(input) {
  return schema.parse(input);
}

export const env = parseEnv(process.env);
