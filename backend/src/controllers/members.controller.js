import {
  memberIdSchema,
  memberInputSchema,
  memberListQuerySchema,
} from '../validators/member.validator.js';

function validationResponse(res, error, message = 'Input anggota tidak valid.') {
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

export function createMembersController({ memberService }) {
  return {
    list: async (req, res) => {
      const input = memberListQuerySchema.safeParse(req.query);
      if (!input.success) {
        return validationResponse(res, input.error, 'Parameter daftar anggota tidak valid.');
      }
      const data = await memberService.list(input.data);
      return res.status(200).json({ success: true, data });
    },

    getById: async (req, res) => {
      const id = memberIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const data = await memberService.getById(id.data.id);
      return res.status(200).json({ success: true, data });
    },

    create: async (req, res) => {
      const input = memberInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await memberService.create(input.data);
      return res.status(201).json({ success: true, data });
    },

    update: async (req, res) => {
      const id = memberIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      const input = memberInputSchema.safeParse(req.body);
      if (!input.success) return validationResponse(res, input.error);

      const data = await memberService.update(id.data.id, input.data);
      return res.status(200).json({ success: true, data });
    },

    delete: async (req, res) => {
      const id = memberIdSchema.safeParse(req.params);
      if (!id.success) return validationResponse(res, id.error);

      await memberService.deleteById(id.data.id);
      return res.status(200).json({
        success: true,
        data: { message: 'Anggota berhasil dihapus.' },
      });
    },
  };
}
