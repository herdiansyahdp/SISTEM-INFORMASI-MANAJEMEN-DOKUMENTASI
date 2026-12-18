import {
  allocateEquipmentSchema,
  eventEquipmentParamsSchema,
  eventIdParamSchema,
} from '../validators/event-equipment.validator.js';

function validationResponse(res, error, message = 'Input alokasi peralatan tidak valid.') {
  return res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message,
      details: error.issues.map(({ path, message: issueMessage }) => ({
        path,
        message: issueMessage,
      })),
    },
  });
}

export function createEventEquipmentController({ eventEquipmentService }) {
  return {
    list: async (req, res) => {
      const params = eventIdParamSchema.safeParse(req.params);
      if (!params.success) return validationResponse(res, params.error);

      const data = await eventEquipmentService.listByEvent(params.data.eventId);
      return res.status(200).json({ success: true, data });
    },

    allocate: async (req, res) => {
      const params = eventIdParamSchema.safeParse(req.params);
      if (!params.success) return validationResponse(res, params.error);

      const body = allocateEquipmentSchema.safeParse(req.body);
      if (!body.success) return validationResponse(res, body.error);

      const data = await eventEquipmentService.allocate(params.data.eventId, body.data);
      return res.status(200).json({ success: true, data });
    },

    remove: async (req, res) => {
      const params = eventEquipmentParamsSchema.safeParse(req.params);
      if (!params.success) return validationResponse(res, params.error);

      await eventEquipmentService.remove(params.data.eventId, params.data.equipmentId);
      return res.status(200).json({
        success: true,
        data: { message: 'Alokasi peralatan berhasil dihapus.' },
      });
    },
  };
}
