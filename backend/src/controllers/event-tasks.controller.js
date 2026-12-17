
import {
  createEventTaskSchema,
  eventTaskIdSchema,
  eventTaskListQuerySchema,
  updateEventTaskSchema,
} from '../validators/event-task.validator.js';

function validationResponse(res, error, message = 'Input tugas acara tidak valid.') {
  return res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message,
      details: error.issues.map(({ path, message }) => ({ path, message })),
    },
  });
}

export function createEventTasksController({ eventTaskService }) {
  return {
    list: async (req, res) => {
      const input = eventTaskListQuerySchema.safeParse(req.query);
      if (!input.success) {
        return validationResponse(res, input.error, 'Parameter daftar tugas tidak valid.');
      }

      const data = await eventTaskService.list(input.data);
      return res.status(200).json({ success: true, data });
    },

    getById: async (req, res) => {
      const input = eventTaskIdSchema.safeParse(req.params);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventTaskService.getById(input.data.id);
      return res.status(200).json({ success: true, data });
    },

    create: async (req, res) => {
      const input = createEventTaskSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventTaskService.create(input.data);
      return res.status(201).json({ success: true, data });
    },

    update: async (req, res) => {
      const id = eventTaskIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const input = updateEventTaskSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await eventTaskService.update(id.data.id, input.data);
      return res.status(200).json({ success: true, data });
    },

    delete: async (req, res) => {
      const id = eventTaskIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      await eventTaskService.deleteById(id.data.id);
      return res.status(200).json({
        success: true,
        data: { message: 'Tugas acara berhasil dihapus.' },
      });
    },
  };
}
