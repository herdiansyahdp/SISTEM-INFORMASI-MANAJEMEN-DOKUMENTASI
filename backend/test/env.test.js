import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { parseEnv } from '../src/config/env.js';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '3000',
  DATABASE_URL: 'mysql://user:password@localhost:3306/simdok_test',
  JWT_SECRET: 'a'.repeat(32),
  JWT_EXPIRES_IN: '8h',
  CORS_ORIGIN: 'http://localhost:5173',
};

function expectInvalid(overrides, field) {
  assert.throws(
    () => parseEnv({ ...validEnv, ...overrides }),
    (error) =>
      error instanceof ZodError &&
      error.issues.some((issue) => issue.path[0] === field),
  );
}

describe('Environment Configuration', () => {
  it('accepts valid environment variables', () => {
    const result = parseEnv(validEnv);

    assert.equal(result.NODE_ENV, 'development');
    assert.equal(result.PORT, 3000);
    assert.equal(result.JWT_EXPIRES_IN, '8h');
  });

  it('applies default values', () => {
    const result = parseEnv({
      ...validEnv,
      NODE_ENV: undefined,
      PORT: undefined,
      JWT_EXPIRES_IN: undefined,
    });

    assert.equal(result.NODE_ENV, 'development');
    assert.equal(result.PORT, 3000);
    assert.equal(result.JWT_EXPIRES_IN, '8h');
  });

  it('rejects an invalid environment mode', () => {
    expectInvalid({ NODE_ENV: 'staging' }, 'NODE_ENV');
  });

  it('rejects port zero', () => {
    expectInvalid({ PORT: '0' }, 'PORT');
  });

  it('rejects ports above 65535', () => {
    expectInvalid({ PORT: '65536' }, 'PORT');
  });

  it('rejects non-numeric ports', () => {
    expectInvalid({ PORT: 'abc' }, 'PORT');
  });

  it('rejects an empty database URL', () => {
    expectInvalid({ DATABASE_URL: '   ' }, 'DATABASE_URL');
  });

  it('rejects a missing database URL', () => {
    expectInvalid({ DATABASE_URL: undefined }, 'DATABASE_URL');
  });

  it('rejects a short JWT secret', () => {
    expectInvalid({ JWT_SECRET: 'short' }, 'JWT_SECRET');
  });

  it('rejects invalid JWT expiration formats', () => {
    for (const value of ['0h', '-1h', 'abc', '123']) {
      expectInvalid({ JWT_EXPIRES_IN: value }, 'JWT_EXPIRES_IN');
    }
  });

  it('accepts valid JWT expiration formats', () => {
    for (const value of ['30s', '15m', '8h', '7d']) {
      const result = parseEnv({
        ...validEnv,
        JWT_EXPIRES_IN: value,
      });

      assert.equal(result.JWT_EXPIRES_IN, value);
    }
  });

  it('transforms multiple CORS origins into an array', () => {
    const result = parseEnv({
      ...validEnv,
      CORS_ORIGIN:
        'http://localhost:5173, http://127.0.0.1:5173',
    });

    assert.deepEqual(result.CORS_ORIGIN, [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]);
  });

  it('rejects an empty CORS origin', () => {
    expectInvalid({ CORS_ORIGIN: '' }, 'CORS_ORIGIN');
  });

  it('rejects wildcard origins', () => {
    expectInvalid({ CORS_ORIGIN: '*' }, 'CORS_ORIGIN');
  });

  it('rejects invalid CORS URLs', () => {
    expectInvalid({
      CORS_ORIGIN: 'localhost:5173',
    }, 'CORS_ORIGIN');
  });

  it('rejects origins containing a path', () => {
    expectInvalid({
      CORS_ORIGIN: 'https://example.com/login',
    }, 'CORS_ORIGIN');
  });

  it('rejects HTTP origins in production', () => {
    expectInvalid({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'http://example.com',
    }, 'CORS_ORIGIN');
  });

  it('accepts HTTPS origins in production', () => {
    const result = parseEnv({
      ...validEnv,
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://example.com',
    });

    assert.deepEqual(result.CORS_ORIGIN, [
      'https://example.com',
    ]);
  });

  it('rejects mixed HTTP and HTTPS origins in production', () => {
    expectInvalid({
      NODE_ENV: 'production',
      CORS_ORIGIN:
        'https://example.com,http://localhost:5173',
    }, 'CORS_ORIGIN');
  });
});