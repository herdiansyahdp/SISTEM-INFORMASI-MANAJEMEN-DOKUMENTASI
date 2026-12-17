import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboard.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function dashboardRouter({ dashboardService, authenticate }) {
  const router = Router();
  const controller = createDashboardController({ dashboardService });

  router.use(authenticate, requirePasswordChangeComplete);
  router.get('/admin', authorize('ADMIN'), controller.admin);
  router.get('/me', authorize('ANGGOTA'), controller.me);

  return router;
}
