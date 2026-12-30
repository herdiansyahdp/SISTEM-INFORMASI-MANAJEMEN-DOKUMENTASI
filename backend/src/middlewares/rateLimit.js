import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

export function createLoginRateLimiter(config) {
  return rateLimit({
    windowMs: config.LOGIN_RATE_LIMIT_WINDOW_MS,
    limit: config.LOGIN_RATE_LIMIT_MAX,

    standardHeaders: 'draft-8',
    legacyHeaders: false,

    skipSuccessfulRequests: true,

    requestWasSuccessful: (_req, res) => {
      return res.statusCode !== 401;
    },

    keyGenerator: (req) => {
      const ip = ipKeyGenerator(req.ip);

      const identifier =
        typeof req.body?.identifier === 'string'
          ? req.body.identifier.trim().toLowerCase().slice(0, 191)
          : '';

      return JSON.stringify([ip, identifier]);
    },

    handler: (_req, res) => {
      return res.status(429).json({
        success: false,
        error: {
          code: 'LOGIN_RATE_LIMIT_EXCEEDED',
          message: 'Terlalu banyak percobaan login gagal. Silakan coba lagi nanti.',
        },
      });
    },
  });
}