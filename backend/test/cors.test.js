import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const app = createApp({
  config: {
    ...env,
    CORS_ORIGIN: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ],
  },
});

describe('CORS Configuration', () => {
  it('allows requests from an allowed origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');

    assert.equal(response.status, 200);

    assert.equal(
      response.headers['access-control-allow-origin'],
      'http://localhost:5173',
    );
  });

  it('does not expose CORS headers for an unlisted origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://example.com');

    assert.equal(response.status, 200);

    assert.equal(
      response.headers['access-control-allow-origin'],
      undefined,
    );
  });

  it('handles preflight requests from an allowed origin', async () => {
    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type,Authorization');

    assert.equal(response.status, 204);

    assert.equal(
      response.headers['access-control-allow-origin'],
      'http://localhost:5173',
    );

    assert.equal(
      response.headers['access-control-allow-methods'],
      'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    );

    assert.equal(
      response.headers['access-control-allow-headers'],
      'Content-Type,Authorization',
    );

    assert.equal(
      response.headers['access-control-max-age'],
      '600',
    );
  });

  it('allows requests without an origin header', async () => {
    const response = await request(app)
      .get('/api/health');

    assert.equal(response.status, 200);

    assert.equal(
      response.headers['access-control-allow-origin'],
      undefined,
    );
  });

  it('allows requests from a second configured origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'http://127.0.0.1:5173');

    assert.equal(response.status, 200);

    assert.equal(
      response.headers['access-control-allow-origin'],
      'http://127.0.0.1:5173',
    );
  });

  it('does not grant preflight access to an unlisted origin', async () => {
    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://example.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type,Authorization');

    assert.equal(response.status, 204);

    assert.equal(
      response.headers['access-control-allow-origin'],
      undefined,
    );
  });
});