
import { Router } from 'express';
import { createAccountController } from '../controllers/account.controller.js';
import { authorize } from '../middlewares/authorize.js';

export default function adminRouter({ accountService, authenticate }) {
  const router = Router();
  const controller = createAccountController({ accountService });

  router.post(
    '/accounts',
    authenticate,
    authorize('ADMIN'),
    controller.create,
  );

  router.get(
    '/accounts',
    authenticate,
    authorize('ADMIN'),
    controller.list,
   );

  router.patch(
    '/accounts/:id',
    authenticate,
    authorize('ADMIN'),
    controller.update,
   );


  return router;
}
