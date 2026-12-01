import { Router } from 'express';
import { createMembersController } from '../controllers/members.controller.js';

export default function membersRouter({ memberService, authenticate }) {
  const router = Router();
  const controller = createMembersController({ memberService });

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', authenticate, controller.create);
  router.put('/:id', authenticate, controller.update);
  router.delete('/:id', authenticate, controller.delete);
  return router;
}
