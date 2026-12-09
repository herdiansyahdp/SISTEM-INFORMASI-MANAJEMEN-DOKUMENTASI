
import { Router } from 'express';
import { createAssignmentsController } from '../controllers/assignments.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function assignmentsRouter({ assignmentService, authenticate }) {
  const router = Router();
  const controller = createAssignmentsController({ assignmentService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', authorize('ADMIN'), controller.create);
  router.put('/:id', authorize('ADMIN'), controller.update);
  router.delete('/:id', authorize('ADMIN'), controller.delete);

  return router;
}
