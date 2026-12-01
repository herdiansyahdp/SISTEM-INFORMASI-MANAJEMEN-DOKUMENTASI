import {
  createEventSchema,
  eventIdSchema,
  eventListQuerySchema,
  updateEventSchema,
} from '../validators/event.validator.js';

function validationResponse(res, error, message = 'Input acara tidak valid.') {
  return res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message,
      details: error.issues.map(({ path, message }) => ({ path, message })),
    },
  });
}

export function createEventsController({ eventService }) {
  return {
    list: async (req, res) => {
      const input = eventListQuerySchema.safeParse(req.query);
      if (!input.success) {
        return validationResponse(res, input.error, 'Parameter daftar acara tidak valid.');
      }

      const data = await eventService.list(input.data);
      return res.status(200).json({ success: true, data });
    },

    getById: async (req, res) => {
      const input = eventIdSchema.safeParse(req.params);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventService.getById(input.data.id);
      return res.status(200).json({ success: true, data });
    },

    create: async (req, res) => {
      const input = createEventSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventService.create(input.data);
      return res.status(201).json({ success: true, data });
    },

    update: async (req, res) => {
      const id = eventIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const input = updateEventSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventService.update(id.data.id, input.data);
      return res.status(200).json({ success: true, data });
    },

    delete: async (req, res) => {
      const id = eventIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      await eventService.deleteById(id.data.id);
      return res.status(200).json({
        success: true,
        data: { message: 'Acara berhasil dihapus.' },
      });
    },
  };
}
