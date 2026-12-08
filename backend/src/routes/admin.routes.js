import { Router } from 'express';
import { createAccountController } from '../controllers/account.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function adminRouter({ accountService, authenticate }) {
  const router = Router();
  const controller = createAccountController({ accountService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.post('/accounts', authorize('ADMIN'), controller.create);
  router.get('/accounts', authorize('ADMIN'), controller.list);
  router.patch('/accounts/:id', authorize('ADMIN'), controller.update);

  return router;
}