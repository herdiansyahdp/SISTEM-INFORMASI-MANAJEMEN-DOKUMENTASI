import { Router } from 'express';

export default function healthRouter({
  prismaClient,
  timeoutMs = 3000,
}) {
  const router = Router();

  router.get('/health', (_req, res) => {
    return res.status(200).json({
      status: 'ok',
      service: 'simdok-api',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (_req, res) => {
    let timeout;

    try {
      const databaseCheck = prismaClient.$queryRaw`SELECT 1`;

      const timeoutCheck = new Promise((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error('Database readiness timeout'));
        }, timeoutMs);
      });

      await Promise.race([databaseCheck, timeoutCheck]);

      return res.status(200).json({
        status: 'ready',
        service: 'simdok-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch {
      return res.status(503).json({
        status: 'not_ready',
        service: 'simdok-api',
        database: 'unavailable',
        timestamp: new Date().toISOString(),
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  return router;
}