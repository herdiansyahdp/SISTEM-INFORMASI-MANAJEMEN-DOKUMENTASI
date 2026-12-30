import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import healthRouter from '../src/routes/health.routes.js';

describe('Health and Readiness Check', () => {
  it('returns health status without accessing the database', async () => {
    let databaseCalled = false;

    const app = createApp({
      prismaClient: {
        $queryRaw: async () => {
          databaseCalled = true;
          throw new Error('Database unavailable');
        },
      },
    });

    const response = await request(app)
      .get('/api/health');

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ok');
    assert.equal(response.body.service, 'simdok-api');
    assert.equal(databaseCalled, false);
    assert.ok(response.body.timestamp);
  });

  it('returns ready when the database is available', async () => {
    let databaseCalled = false;

    const app = createApp({
      prismaClient: {
        $queryRaw: async () => {
          databaseCalled = true;
          return [{ result: 1 }];
        },
      },
    });

    const response = await request(app)
      .get('/api/ready');

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ready');
    assert.equal(response.body.service, 'simdok-api');
    assert.equal(response.body.database, 'connected');
    assert.equal(databaseCalled, true);
    assert.ok(response.body.timestamp);
  });

  it('returns 503 when the database is unavailable', async () => {
    const app = createApp({
      prismaClient: {
        $queryRaw: async () => {
          throw new Error('Database connection failed');
        },
      },
    });

    const response = await request(app)
      .get('/api/ready');

    assert.equal(response.status, 503);
    assert.equal(response.body.status, 'not_ready');
    assert.equal(response.body.database, 'unavailable');
    assert.ok(response.body.timestamp);
  });

  it('returns 503 when the database check times out', async () => {
    const app = express();

    app.use('/api', healthRouter({
      prismaClient: {
        $queryRaw: () => new Promise(() => {}),
      },
      timeoutMs: 50,
    }));

    const response = await request(app)
      .get('/api/ready')
      .timeout({ deadline: 2000 });

    assert.equal(response.status, 503);
    assert.equal(response.body.status, 'not_ready');
    assert.equal(response.body.database, 'unavailable');
  });

  it('does not expose internal database errors', async () => {
    const app = createApp({
      prismaClient: {
        $queryRaw: async () => {
          throw new Error('Internal database credentials error');
        },
      },
    });

    const response = await request(app)
      .get('/api/ready');

    assert.equal(response.status, 503);
    assert.equal(response.body.error, undefined);
    assert.equal(response.body.stack, undefined);

    assert.equal(
      response.text.includes('Internal database credentials error'),
      false,
    );
  });
});