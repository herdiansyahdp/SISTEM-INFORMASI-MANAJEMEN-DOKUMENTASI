import { Router } from 'express';
import { createEventsController } from '../controllers/events.controller.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function eventsRouter({ eventService, authenticate }) {
  const router = Router();
  const controller = createEventsController({ eventService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.delete);

  return router;
}