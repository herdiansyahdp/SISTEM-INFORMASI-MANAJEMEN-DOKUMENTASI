
import { HttpError } from '../utils/httpError.js';

export function requirePasswordChangeComplete(req, _res, next) {
  if (req.user?.mustChangePassword === true) {
    return next(
      new HttpError(
        401,
        'MUST_CHANGE_PASSWORD',
        'Kamu harus mengganti password sebelum mengakses fitur ini.',
      ),
    );
  }

  return next();
}
