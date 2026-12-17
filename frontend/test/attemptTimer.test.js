// E-03 / E-09: the exam countdown follows the server deadline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRemainingSeconds } from '../src/features/exam/utils/attemptTimer.js';

const T0 = Date.parse('2026-12-15T10:00:00.000Z');

test('uses server deadline minus server time, ignoring a skewed device clock', () => {
  const attempt = { startTime: new Date(T0).toISOString(), deadline: new Date(T0 + 30 * 60000).toISOString(), serverNow: new Date(T0 + 10 * 60000).toISOString() };
  // Device clock is 2 hours ahead: the countdown must not change.
  assert.equal(computeRemainingSeconds(attempt, 30, T0 + 2 * 3600000), 20 * 60);
});

test('the server deadline wins over start + duration (exam window closes early)', () => {
  const attempt = { startTime: new Date(T0).toISOString(), deadline: new Date(T0 + 5 * 60000).toISOString(), serverNow: new Date(T0).toISOString() };
  assert.equal(computeRemainingSeconds(attempt, 60, T0), 5 * 60);
});

test('expired attempts load with 0 seconds (which triggers the immediate auto-submit)', () => {
  const attempt = { deadline: new Date(T0).toISOString(), serverNow: new Date(T0 + 1000).toISOString() };
  assert.equal(computeRemainingSeconds(attempt, 60, T0), 0);
  assert.equal(computeRemainingSeconds({ startTime: new Date(T0).toISOString() }, 60, T0 + 61 * 60000), 0);
});

test('falls back to start + duration when the server sends no deadline', () => {
  assert.equal(computeRemainingSeconds({ startTime: new Date(T0).toISOString() }, 60, T0 + 15 * 60000), 45 * 60);
  assert.equal(computeRemainingSeconds({ createdAt: new Date(T0).toISOString() }, 10, T0), 10 * 60);
});

test('malformed data never yields NaN or a negative countdown', () => {
  assert.equal(computeRemainingSeconds({}, undefined, T0), 0);
  assert.equal(computeRemainingSeconds({ deadline: 'bad', serverNow: 'bad', startTime: 'bad' }, 30, T0), 0);
  assert.equal(computeRemainingSeconds(null, 30, T0), 0);
});
