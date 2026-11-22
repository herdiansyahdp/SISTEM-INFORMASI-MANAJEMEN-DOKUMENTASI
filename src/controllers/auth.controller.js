import { loginSchema } from '../validators/auth.validator.js';

export function createAuthController({ authService }) {
  return {
    login: async (req, res) => {
      const input = loginSchema.safeParse(req.body);
      if (!input.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Input login tidak valid.',
            details: input.error.issues.map(({ path, message }) => ({ path, message })),
          },
        });
      }

      const data = await authService.login(input.data);
      return res.status(200).json({ success: true, data });
    },
    logout: async (req, res) => {
      await authService.logout({
        jti: req.auth.jti,
        expiresAt: req.auth.expiresAt,
        userId: req.user.id,
      });
      return res.status(200).json({
        success: true,
        data: { message: 'Logout berhasil.' },
      });
    },
  };
}
