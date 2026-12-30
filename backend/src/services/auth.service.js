
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { createSessionState } from '../utils/sessionState.js';

export function createAuthService({ prisma, env }) {
  return {
    async login({ identifier, password }) {
      const user = await prisma.user.findFirst({
        where: {
          OR: [{ username: identifier }, { email: identifier }],
        },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          passwordHash: true,
          role: true,
          memberId: true,
          isActive: true,
          mustChangePassword: true,
          sessionVersion: true,
        },
      });

      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new HttpError(
          401,
          'INVALID_CREDENTIALS',
          'Username/email atau password salah.',
        );
      }

      if (user.isActive === false) {
        throw new HttpError(
          403,
          'ACCOUNT_INACTIVE',
          'Akun kamu sedang dinonaktifkan.',
        );
      }

      const jti = randomUUID();
      const token = jwt.sign({ sv: user.sessionVersion ?? null }, env.JWT_SECRET, {
        algorithm: 'HS256',
        subject: String(user.id),
        jwtid: jti,
        expiresIn: env.JWT_EXPIRES_IN,
      });

      return {
        accessToken: token,
        tokenType: 'Bearer',
        expiresIn: env.JWT_EXPIRES_IN,
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          memberId: user.memberId,
          mustChangePassword: user.mustChangePassword,
        },
      };
    },

    async changePassword({ userId, currentPassword, newPassword, jti, sessionVersion }) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          passwordHash: true,
        },
      });

      if (!user) {
        throw new HttpError(
          404,
          'ACCOUNT_NOT_FOUND',
          'Akun tidak ditemukan.',
        );
      }

      const passwordMatches = await bcrypt.compare(
        currentPassword,
        user.passwordHash,
      );

      if (!passwordMatches) {
        throw new HttpError(
          401,
          'INVALID_CURRENT_PASSWORD',
          'Password saat ini tidak sesuai.',
        );
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);

      try {
        await prisma.user.update({
          where: { id: userId, passwordHash: user.passwordHash, isActive: true, sessionVersion },
          data: {
            passwordHash,
            mustChangePassword: false,
            ...createSessionState(jti),
          },
          select: { id: true },
        });
      } catch (error) {
        if (error?.code === 'P2025') {
          throw new HttpError(
            401,
            'TOKEN_REVOKED',
            'Sesi sudah berubah. Silakan login kembali.',
          );
        }

        throw error;
      }
    },

    async logout({ jti, expiresAt, userId }) {
      await prisma.revokedToken.upsert({
        where: { jti },
        update: {},
        create: { jti, expiresAt, userId },
      });
    },
  };
}
