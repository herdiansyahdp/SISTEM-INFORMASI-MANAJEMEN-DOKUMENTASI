
import { Router } from 'express';
import { createEventTasksController } from '../controllers/event-tasks.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function eventTasksRouter({ eventTaskService, authenticate }) {
  const router = Router();
  const controller = createEventTasksController({ eventTaskService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', authorize('ADMIN'), controller.create);
  router.put('/:id', authorize('ADMIN'), controller.update);
  router.delete('/:id', authorize('ADMIN'), controller.delete);

  return router;
}
