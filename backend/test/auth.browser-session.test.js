import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';

const origin = 'https://simdok.test';
const headers = { Origin: origin, 'X-Simdok-Session': 'cookie' };
const input = { identifier: 'test-user', password: 'password-test' };

function fixture() {
  const user = {
    id: 13, username: input.identifier, role: 'ANGGOTA', memberId: 7,
    name: 'Tester', isActive: true, mustChangePassword: false,
  };
  const hash = bcrypt.hashSync(input.password, 4);
  const revoked = new Set();
  const prismaClient = {
    user: {
      findFirst: async () => ({ ...user, passwordHash: hash }),
      findUnique: async () => user,
    },
    revokedToken: {
      findUnique: async ({ where }) => revoked.has(where.jti) ? { id: 1 } : null,
      upsert: async ({ where }) => revoked.add(where.jti),
    },
  };
  const app = createApp({
    prismaClient,
    config: {
      NODE_ENV: 'production', CORS_ORIGIN: [origin],
      JWT_SECRET: 'browser-session-test-only-do-not-use-in-production',
      JWT_EXPIRES_IN: '8h', LOGIN_RATE_LIMIT_MAX: 5, LOGIN_RATE_LIMIT_WINDOW_MS: 900000,
    },
  });
  const client = request(app);
  const login = () => client.post('/api/auth/login').set(headers).send(input).expect(200);
  return { client, user, login };
}

test('cookie produksi memulihkan profil dan logout mencabut sesi', async () => {
  const { client, login } = fixture();
  const response = await login();
  assert.deepEqual(Object.keys(response.body.data), ['user']);
  const [cookie] = response.headers['set-cookie'];
  for (const flag of ['__Host-simdok=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Expires=']) {
    assert.ok(cookie.includes(flag));
  }
  assert.doesNotMatch(cookie, /Domain=/i);
  const session = { ...headers, Cookie: cookie.split(';')[0] };
  const me = await client.get('/api/auth/me').set(session).expect(200);
  assert.equal(me.body.data.memberId, 7);
  assert.match(me.headers['cache-control'], /no-store/);
  await client.get('/api/auth/me').set('Cookie', session.Cookie).expect(401);
  await client.post('/api/auth/logout').set(session).set('X-Simdok-User', '8').expect(401);
  const logout = await client.post('/api/auth/logout').set(session).expect(200);
  assert.match(logout.headers['set-cookie'][0], /Expires=.*1970/);
  await client.get('/api/auth/me').set(session).expect(401);
});

test('sesi ditolak jika akun dinonaktifkan atau cookie rusak', async () => {
  const { client, login, user } = fixture();
  const response = await login();
  user.isActive = false;
  await client.get('/api/auth/me').set(headers)
    .set('Cookie', response.headers['set-cookie'][0].split(';')[0]).expect(403);
  await client.get('/api/auth/me').set(headers).set('Cookie', '__Host-simdok=invalid').expect(401);
});

test('menolak origin asing dan mempertahankan login Bearer', async () => {
  const { client } = fixture();
  await client.post('/api/auth/login').set(headers).set('Origin', 'https://other.test')
    .send(input).expect(403);
  const result = await client.post('/api/auth/login').send(input).expect(200);
  assert.equal(result.headers['set-cookie'], undefined);
  await client.get('/api/auth/me').set('Authorization', 'Bearer ' + result.body.data.accessToken)
    .expect(200);
});
