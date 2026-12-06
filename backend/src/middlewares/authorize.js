
import { HttpError } from '../utils/httpError.js';

export function authorize(...allowedRoles) {
  return function authorizeRole(req, _res, next) {
    if (!req.user) {
      return next(new HttpError(
        401,
        'AUTHENTICATION_REQUIRED',
        'Autentikasi diperlukan.',
      ));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new HttpError(
        403,
        'FORBIDDEN',
        'Kamu tidak memiliki izin untuk mengakses fitur ini.',
      ));
    }

    return next();
  };
}
