import { Router } from 'express';
import { createEquipmentController } from '../controllers/equipment.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function equipmentRouter({ equipmentService, authenticate }) {
  const router = Router();
  const controller = createEquipmentController({ equipmentService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', authorize('ADMIN'), controller.list);
  router.get('/:id', authorize('ADMIN'), controller.getById);
  router.post('/', authorize('ADMIN'), controller.create);
  router.put('/:id', authorize('ADMIN'), controller.update);
  router.delete('/:id', authorize('ADMIN'), controller.delete);

  return router;
}
