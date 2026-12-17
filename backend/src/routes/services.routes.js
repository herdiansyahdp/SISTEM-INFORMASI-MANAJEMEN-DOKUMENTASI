import { Router } from 'express';
import { createServicesController } from '../controllers/services.controller.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function servicesRouter({ serviceService, authenticate }) {
  const router = Router();
  const controller = createServicesController({ serviceService });

  router.use(authenticate, requirePasswordChangeComplete);
  router.get('/', controller.list);

  return router;
}
