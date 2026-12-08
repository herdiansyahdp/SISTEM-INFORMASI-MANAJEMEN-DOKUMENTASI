
import { Router } from 'express';
import { createAssignmentsController } from '../controllers/assignments.controller.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function assignmentsRouter({ assignmentService, authenticate }) {
  const router = Router();
  const controller = createAssignmentsController({ assignmentService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.delete);

  return router;
}
