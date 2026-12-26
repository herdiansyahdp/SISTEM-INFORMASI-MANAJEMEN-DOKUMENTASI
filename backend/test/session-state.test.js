import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createSessionState, isValidSessionVersion, matchesSession } from '../src/utils/sessionState.js';

const first = '123e4567-e89b-42d3-a456-426614174001';
const second = '123e4567-e89b-42d3-a456-426614174002';

it('supports legacy sessions only while generation is unchanged', () => {
  assert.ok(matchesSession({ jti: first }, { sessionVersion: null }));
  const updated = createSessionState();
  assert.ok(isValidSessionVersion(updated.sessionVersion));
  assert.equal(matchesSession({ jti: first }, updated), false);
  assert.ok(matchesSession({ jti: first, sv: updated.sessionVersion }, updated));
});

it('keeps only the current token on password change, including repeat changes', () => {
  const initial = createSessionState(first);
  const latest = createSessionState(first);
  assert.notEqual(latest.sessionVersion, initial.sessionVersion);
  assert.equal(matchesSession({ jti: second, sv: initial.sessionVersion }, latest), false);
  assert.ok(matchesSession({ jti: first }, latest));
  assert.equal(matchesSession({ jti: first }, createSessionState()), false);
});

it('rejects malformed version claims', () => {
  for (const invalid of [42, {}, [], 'invalid', false]) assert.equal(isValidSessionVersion(invalid), false);
  assert.ok(isValidSessionVersion(null));
  assert.ok(isValidSessionVersion(undefined));
});
