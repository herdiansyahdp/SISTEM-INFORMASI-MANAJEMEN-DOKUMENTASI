import { Router } from 'express';
import { createEventsController } from '../controllers/events.controller.js';

export default function eventsRouter({ eventService, authenticate }) {
  const router = Router();
  const controller = createEventsController({ eventService });

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', authenticate, controller.create);
  router.put('/:id', authenticate, controller.update);
  router.delete('/:id', authenticate, controller.delete);
  return router;
}
