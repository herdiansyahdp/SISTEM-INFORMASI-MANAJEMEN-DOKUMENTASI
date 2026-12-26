import { it } from 'node:test';
import assert from 'node:assert/strict';
import { computeMaxConcurrentUsage } from '../src/utils/equipmentUsage.js';

const at = (hour) => new Date(Date.UTC(2027, 0, 1, hour));
const row = (start, end, quantity) => ({ quantity, event: { startTime: at(start), endTime: at(end) } });
const interval = { startTime: at(10), endTime: at(14) };

it('uses peak simultaneous demand rather than sum of partially overlapping allocations', () => {
  assert.equal(computeMaxConcurrentUsage([row(8, 12, 2), row(12, 16, 2)], interval), 2);
  assert.equal(computeMaxConcurrentUsage([row(8, 12, 2), row(11, 16, 2)], interval), 4);
});

it('clips to the requested interval and excludes adjacent or unrelated allocations', () => {
  assert.equal(computeMaxConcurrentUsage([row(6, 9, 99), row(9, 10, 99), row(9, 11, 2), row(14, 16, 99)], interval), 2);
  assert.equal(computeMaxConcurrentUsage([], interval), 0);
});

it('computes whole-schedule peak for equipment quantity changes', () => {
  assert.equal(computeMaxConcurrentUsage([row(8, 10, 3), row(10, 12, 5), row(11, 13, 2)]), 7);
});
