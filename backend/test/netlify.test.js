import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import api, { config } from '../netlify/functions/api.mjs';
import { env } from '../src/config/env.js';

function callApi(path, options = {}) {
  const request = new Request('https://simdok.test' + path, options);

  return api(request, {
    ip: '192.0.2.1',
    requestId: 'test-netlify',
  });
}

describe('Adapter Netlify SIMDOK', () => {
  it('meneruskan GET /api/health ke Express', async () => {
    assert.equal(config.path, '/api/*');

    const res = await callApi('/api/health');

    assert.equal(res.status, 200);

    const body = await res.json();

    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'simdok-api');
  });

  it('menangani preflight CORS tanpa body', async () => {
    const origin = env.CORS_ORIGIN[0];

    const res = await callApi('/api/auth/login', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type',
      },
    });

    assert.equal(res.status, 204);

    assert.equal(
      res.headers.get('access-control-allow-origin'),
      origin,
    );

    assert.equal(await res.text(), '');
  });

  it('menolak akses profil tanpa token', async () => {
    const res = await callApi('/api/auth/me');

    assert.equal(res.status, 401);

    assert.equal(
      (await res.json()).error.code,
      'AUTHENTICATION_REQUIRED',
    );
  });

  it('meneruskan JSON login yang tidak lengkap ke validator', async () => {
    const res = await callApi('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        identifier: 'uji',
      }),
    });

    assert.equal(res.status, 400);

    assert.equal(
      (await res.json()).error.code,
      'VALIDATION_ERROR',
    );
  });

  it('mengembalikan HEAD tanpa body', async () => {
    const res = await callApi('/api/health', {
      method: 'HEAD',
    });

    assert.equal(res.status, 200);
    assert.equal(await res.text(), '');
  });
});