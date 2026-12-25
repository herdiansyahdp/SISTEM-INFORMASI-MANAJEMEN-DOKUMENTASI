import { Router } from 'express';
import { createEventEquipmentController } from '../controllers/event-equipment.controller.js';
import { authorize } from '../middlewares/authorize.js';
import { requirePasswordChangeComplete } from '../middlewares/requirePasswordChangeComplete.js';

export default function eventEquipmentRouter({ eventEquipmentService, authenticate }) {
  const router = Router({ mergeParams: true });
  const controller = createEventEquipmentController({ eventEquipmentService });

  router.use(authenticate, requirePasswordChangeComplete);

  router.get('/', authorize('ADMIN'), controller.list);
  router.post('/', authorize('ADMIN'), controller.allocate);
  router.delete('/:equipmentId', authorize('ADMIN'), controller.remove);

  return router;
}
