import { HttpError } from '../utils/httpError.js';

export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
  }

  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Request body harus berupa JSON yang valid.' },
    });
  }

  console.error('Unhandled request error:', error?.name ?? 'Error', error?.code ?? 'NO_CODE');
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'Terjadi kesalahan pada server.' },
  });
}
