import { Router } from 'express';
import { createAssignmentsController } from '../controllers/assignments.controller.js';

export default function assignmentsRouter({ assignmentService, authenticate }) {
  const router = Router();
  const controller = createAssignmentsController({ assignmentService });

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', authenticate, controller.create);
  router.put('/:id', authenticate, controller.update);
  router.delete('/:id', authenticate, controller.delete);
  return router;
}
