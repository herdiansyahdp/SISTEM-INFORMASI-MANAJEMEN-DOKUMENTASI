
import {
  loginSchema,
  changePasswordSchema,
} from '../validators/auth.validator.js';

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
            details: input.error.issues.map(({ path, message }) => ({
              path,
              message,
            })),
          },
        });
      }

      const data = await authService.login(input.data);
      if (req.browserSession) {
        req.browserSession.save(data.accessToken);
        return res.status(200).json({ success: true, data: { user: data.user } });
      }

      return res.status(200).json({
        success: true,
        data,
      });
    },

    me: async (req, res) => {
      const {
        id,
        name,
        username,
        email,
        role,
        memberId,
        mustChangePassword,
      } = req.user;

      return res.status(200).json({
        success: true,
        data: {
          id,
          name,
          username,
          email,
          role,
          memberId,
          mustChangePassword,
        },
      });
    },

    changePassword: async (req, res) => {
      const input = changePasswordSchema.safeParse(req.body);

      if (!input.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Input perubahan password tidak valid.',
            details: input.error.issues.map(({ path, message }) => ({
              path,
              message,
            })),
          },
        });
      }

      await authService.changePassword({
        userId: req.user.id,
        jti: req.auth.jti,
        sessionVersion: req.auth.sessionVersion,
        ...input.data,
      });

      return res.status(200).json({
        success: true,
        data: {
          message: 'Password berhasil diubah.',
        },
      });
    },

    logout: async (req, res) => {
      await authService.logout({
        jti: req.auth.jti,
        expiresAt: req.auth.expiresAt,
        userId: req.user.id,
      });
      req.browserSession?.clear();

      return res.status(200).json({
        success: true,
        data: {
          message: 'Logout berhasil.',
        },
      });
    },
  };
}
