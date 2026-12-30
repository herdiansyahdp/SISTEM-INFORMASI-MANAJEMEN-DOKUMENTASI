
import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';

export default function authRouter({ authService, authenticate, loginRateLimiter }) {
  const router = Router();
  const controller = createAuthController({ authService });

  router.post('/login', loginRateLimiter, controller.login);

  router.get('/me', authenticate, controller.me);

  router.patch(
    '/me/password',
    authenticate,
    controller.changePassword,
  );

  router.post('/logout', authenticate, controller.logout);

  return router;
}
