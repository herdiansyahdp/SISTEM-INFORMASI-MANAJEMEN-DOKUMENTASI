import { Router } from 'express';
import { createMembersController } from '../controllers/members.controller.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function membersRouter({ memberService, authenticate }) {
  const router = Router();
  const controller = createMembersController({ memberService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.delete);

  return router;
}