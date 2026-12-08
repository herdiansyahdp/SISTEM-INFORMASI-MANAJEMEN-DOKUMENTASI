
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { requirePasswordChangeComplete } from '../src/middlewares/requirePasswordChangeComplete.js';

function makeApp(mustChangePassword) {
  const app = express();

  app.get(
    '/protected',
    (req, _res, next) => {
      req.user = { mustChangePassword };
      next();
    },
    requirePasswordChangeComplete,
    (_req, res) => {
      res.status(200).json({ success: true });
    },
  );

  app.use((error, _req, res, _next) => {
    res.status(error.status ?? 500).json({
      success: false,
      error: {
        code: error.code ?? 'INTERNAL_SERVER_ERROR',
        message: error.message,
      },
    });
  });

  return app;
}

describe('requirePasswordChangeComplete middleware', () => {
  it('rejects users who must change their password', async () => {
    const response = await request(makeApp(true)).get('/protected');

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'MUST_CHANGE_PASSWORD');
  });

  it('allows users who have completed password change', async () => {
    const response = await request(makeApp(false)).get('/protected');

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  it('allows users when the flag is absent', async () => {
    const response = await request(makeApp(undefined)).get('/protected');

    assert.equal(response.status, 200);
  });
});
