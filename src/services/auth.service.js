import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';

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
        },
      });

      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Username/email atau password salah.');
      }

      const jti = randomUUID();
      const token = jwt.sign({}, env.JWT_SECRET, {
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
        },
      };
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
