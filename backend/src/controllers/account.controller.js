
import {
  createAccountSchema,
  accountListQuerySchema,
  accountIdParamSchema,
  updateAccountSchema,
} from '../validators/account.validator.js';

function validationResponse(res, error) {
  return res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Input akun tidak valid.',
      details: error.issues.map(({ path, message }) => ({
        path,
        message,
      })),
    },
  });
}

export function createAccountController({ accountService }) {
  return {
    create: async (req, res) => {
      const input = createAccountSchema.safeParse(req.body);

      if (!input.success) {
        return validationResponse(res, input.error);
      }

      const data = await accountService.createAccount(input.data);

      return res.status(201).json({
        success: true,
        data,
      });
    },

    list: async (req, res) => {
      const input = accountListQuerySchema.safeParse(req.query);

      if (!input.success) {
        return validationResponse(res, input.error);
      }

      const data = await accountService.listAccounts(input.data);

      return res.status(200).json({
        success: true,
        data,
      });
    },

    update: async (req, res) => {
      const params = accountIdParamSchema.safeParse(req.params);

      if (!params.success) {
        return validationResponse(res, params.error);
      }

      const input = updateAccountSchema.safeParse(req.body);

      if (!input.success) {
        return validationResponse(res, input.error);
      }

      const data = await accountService.updateAccount(
        params.data.id,
        input.data,
      );

      return res.status(200).json({
        success: true,
        data,
      });
    },
  };
}
