import {
  equipmentIdSchema,
  equipmentInputSchema,
  equipmentListQuerySchema,
} from '../validators/equipment.validator.js';

function validationResponse(res, error, message = 'Input peralatan tidak valid.') {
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

export function createEquipmentController({ equipmentService }) {
  return {
    list: async (req, res) => {
      const input = equipmentListQuerySchema.safeParse(req.query);
      if (!input.success) {
        return validationResponse(res, input.error, 'Parameter daftar peralatan tidak valid.');
      }

      const data = await equipmentService.list(input.data);
      return res.status(200).json({ success: true, data });
    },

    getById: async (req, res) => {
      const id = equipmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const data = await equipmentService.getById(id.data.id);
      return res.status(200).json({ success: true, data });
    },

    create: async (req, res) => {
      const input = equipmentInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await equipmentService.create(input.data);
      return res.status(201).json({ success: true, data });
    },

    update: async (req, res) => {
      const id = equipmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const input = equipmentInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await equipmentService.update(id.data.id, input.data);
      return res.status(200).json({ success: true, data });
    },

    delete: async (req, res) => {
      const id = equipmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      await equipmentService.deleteById(id.data.id);
      return res.status(200).json({
        success: true,
        data: { message: 'Peralatan berhasil dihapus.' },
      });
    },
  };
}
