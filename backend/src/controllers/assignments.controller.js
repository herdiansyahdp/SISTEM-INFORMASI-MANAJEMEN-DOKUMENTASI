import {
  assignmentIdSchema,
  assignmentInputSchema,
  assignmentListQuerySchema,
} from '../validators/assignment.validator.js';

function validationResponse(res, error, message = 'Input penugasan tidak valid.') {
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

export function createAssignmentsController({ assignmentService }) {
  return {
    list: async (req, res) => {
      const input = assignmentListQuerySchema.safeParse(req.query);
      if (!input.success) {
        return validationResponse(res, input.error, 'Parameter daftar penugasan tidak valid.');
      }
      const data = await assignmentService.list(input.data);
      return res.status(200).json({ success: true, data });
    },

    getById: async (req, res) => {
      const id = assignmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const data = await assignmentService.getById(id.data.id);
      return res.status(200).json({ success: true, data });
    },

    create: async (req, res) => {
      const input = assignmentInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await assignmentService.create(input.data);
      return res.status(201).json({ success: true, data });
    },

    update: async (req, res) => {
      const id = assignmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const input = assignmentInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await assignmentService.update(id.data.id, input.data);
      return res.status(200).json({ success: true, data });
    },

    delete: async (req, res) => {
      const id = assignmentIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      await assignmentService.deleteById(id.data.id);
      return res.status(200).json({
        success: true,
        data: { message: 'Penugasan berhasil dibatalkan.' },
      });
    },
  };
}
