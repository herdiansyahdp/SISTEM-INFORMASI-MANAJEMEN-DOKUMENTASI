import jwt from 'jsonwebtoken';

// Header khusus ini hanya dipakai frontend melalui proxy satu origin.
// Jangan tambahkan ke allowedHeaders CORS. Klien Bearer tetap memakai API lama.
export function browserSession(config) {
  const secure = config.NODE_ENV === 'production';
  const name = secure ? '__Host-simdok' : 'simdok_dev';
  const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' };

  return (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.get('X-Simdok-Session') !== 'cookie') return next();

    const origin = req.get('Origin');
    if ((origin && !config.CORS_ORIGIN?.includes(origin)) ||
        req.get('Sec-Fetch-Site') === 'cross-site' || req.get('Authorization')) {
      return res.status(403).json({
        success: false,
        error: { code: 'SESSION_ORIGIN_DENIED', message: 'Permintaan sesi ditolak.' },
      });
    }

    const prefix = name + '=';
    const cookie = req.get('Cookie')?.split(';').map(part => part.trim())
      .find(part => part.startsWith(prefix));
    req.browserSession = {
      token: cookie?.slice(prefix.length),
      save(token) {
        // Hanya token keluaran authService.login, dengan masa berlaku JWT yang sama.
        const { exp } = jwt.decode(token);
        res.cookie(name, token, { ...options, expires: new Date(exp * 1000) });
      },
      clear() {
        res.clearCookie(name, options);
      },
    };
    return next();
  };
}
