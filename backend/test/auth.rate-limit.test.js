import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const user = {
  id: 1,
  username: 'uji',
  email: 'uji@example.test',
  isActive: true,
  passwordHash: bcrypt.hashSync('benar123', 4),
};

function setup(limit = 1, windowMs = 900000, findFirst = async () => user) {
  const app = createApp({
    prismaClient: {
      user: { findFirst },
    },
    config: {
      ...env,
      JWT_SECRET: 'x'.repeat(32),
      LOGIN_RATE_LIMIT_MAX: limit,
      LOGIN_RATE_LIMIT_WINDOW_MS: windowMs,
    },
  });

  return (password = 'salah123', identifier = 'uji') =>
    request(app)
      .post('/api/auth/login')
      .send({ identifier, password });
}

describe('Pembatasan login', () => {
  it('mengembalikan 401 untuk lima kegagalan lalu 429', async () => {
    const login = setup(5);

    for (let i = 0; i < 5; i++) {
      await login().expect(401);
    }

    const res = await login('benar123').expect(429);

    assert.equal(
      res.body.error.code,
      'LOGIN_RATE_LIMIT_EXCEEDED',
    );

    assert.ok(Number(res.headers['retry-after']) > 0);
  });

  it('tidak menghitung login berhasil', async () => {
    const login = setup();

    await login('benar123').expect(200);
    await login().expect(401);
  });

  it('tidak menghitung input tidak valid', async () => {
    const login = setup();

    await login('').expect(400);
    await login().expect(401);
  });

  it('tidak menghitung kesalahan server', async () => {
    let first = true;

    const login = setup(1, 900000, async () => {
      if (first) {
        first = false;
        throw new Error('Simulasi gangguan database');
      }

      return null;
    });

    await login().expect(500);
    await login().expect(401);
  });

  it('menyamakan kapitalisasi dan spasi identifier', async () => {
    const login = setup();

    await login().expect(401);
    await login('salah123', ' UJI ').expect(429);
  });

  it('memisahkan penghitung antar-identifier', async () => {
    const login = setup();

    await login().expect(401);
    await login('salah123', 'lain').expect(401);
  });

  it('menerima login lagi setelah periode berakhir', async () => {
    const login = setup(1, 1000);

    await login().expect(401);
    await login().expect(429);

    await wait(1100);

    await login('benar123').expect(200);
  });
});