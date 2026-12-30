
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { isValidSessionVersion, matchesSession } from '../utils/sessionState.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createAuthenticate({ database = prisma, config = env } = {}) {
  return async function authenticate(req, _res, next) {
    const authorization = req.browserSession?.token
      ? `Bearer ${req.browserSession.token}`
      : req.get('authorization');

    if (!authorization) {
      return next(new HttpError(
        401,
        'AUTHENTICATION_REQUIRED',
        'Token autentikasi diperlukan.',
      ));
    }

    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);

    if (!match) {
      return next(new HttpError(
        401,
        'INVALID_TOKEN',
        'Token autentikasi tidak valid.',
      ));
    }

    let claims;

    try {
      claims = jwt.verify(match[1], config.JWT_SECRET, {
        algorithms: ['HS256'],
      });
    } catch {
      return next(new HttpError(
        401,
        'INVALID_TOKEN',
        'Token autentikasi tidak valid atau sudah kedaluwarsa.',
      ));
    }

    const now = Math.floor(Date.now() / 1000);

    const validClaims = claims && typeof claims === 'object'
      && typeof claims.sub === 'string'
      && /^[1-9]\d*$/.test(claims.sub)
      && Number.isSafeInteger(Number(claims.sub))
      && Number(claims.sub) <= 2_147_483_647
      && typeof claims.jti === 'string'
      && UUID_PATTERN.test(claims.jti)
      && isValidSessionVersion(claims.sv)
      && Number.isInteger(claims.iat)
      && claims.iat <= now + 60
      && Number.isInteger(claims.exp)
      && claims.exp > now;

    if (!validClaims) {
      return next(new HttpError(
        401,
        'INVALID_TOKEN',
        'Token autentikasi tidak valid.',
      ));
    }

    // Jangan jalankan aksi tab lama atas nama akun lain setelah pergantian sesi.
    const expectedId = req.browserSession && req.get('X-Simdok-User');
    if (expectedId && expectedId !== claims.sub) {
      return next(new HttpError(401, 'INVALID_TOKEN', 'Akun aktif telah berubah.'));
    }

    try {
      const revoked = await database.revokedToken.findUnique({
        where: { jti: claims.jti },
        select: { id: true },
      });

      if (revoked) {
        return next(new HttpError(
          401,
          'TOKEN_REVOKED',
          'Token autentikasi sudah dicabut.',
        ));
      }

      const user = await database.user.findUnique({
        where: { id: Number(claims.sub) },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          role: true,
          memberId: true,
          isActive: true,
          mustChangePassword: true,
          sessionVersion: true,
          sessionKeeperJti: true,
        },
      });

      if (!user) {
        return next(new HttpError(
          401,
          'INVALID_TOKEN',
          'Token autentikasi tidak valid.',
        ));
      }

      if (user.isActive === false) {
        return next(new HttpError(
          403,
          'ACCOUNT_INACTIVE',
          'Akun kamu sedang dinonaktifkan.',
        ));
      }

      if (!matchesSession(claims, user)) {
        return next(new HttpError(401, 'TOKEN_REVOKED', 'Token autentikasi sudah dicabut.'));
      }

      const { sessionVersion, sessionKeeperJti: _keeper, ...safeUser } = user;
      req.user = safeUser;
      req.auth = {
        jti: claims.jti,
        sessionVersion: sessionVersion ?? null,
        expiresAt: new Date(claims.exp * 1000),
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export const authenticate = createAuthenticate();
