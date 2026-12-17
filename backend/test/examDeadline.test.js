// Unit tests for the server-side exam deadline rules (E-03 / E-09).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBMISSION_GRACE_MS,
  getSessionDeadline,
  isPastDeadline,
  isPastSubmissionWindow
} from '../src/modules/exam-sessions/examDeadline.js';

const T0 = Date.parse('2026-12-15T10:00:00.000Z');
const MIN = 60 * 1000;
const session = { startTime: new Date(T0) };

test('deadline is start + duration when the exam window ends later', () => {
  const deployment = { duration: 30, endTime: new Date(T0 + 60 * MIN) };
  assert.equal(getSessionDeadline(session, deployment), T0 + 30 * MIN);
});

test('deadline is the window end when it closes before the time limit', () => {
  const deployment = { duration: 60, endTime: new Date(T0 + 20 * MIN) };
  assert.equal(getSessionDeadline(session, deployment), T0 + 20 * MIN);
});

test('deadline ignores a missing or unparseable endTime', () => {
  assert.equal(getSessionDeadline(session, { duration: 10 }), T0 + 10 * MIN);
  assert.equal(getSessionDeadline(session, { duration: 10, endTime: 'not a date' }), T0 + 10 * MIN);
});

test('no computable deadline means never expired (no false finalization)', () => {
  const broken = { startTime: 'garbage' };
  assert.equal(getSessionDeadline(broken, { duration: 'x' }), null);
  assert.equal(isPastDeadline(broken, { duration: 'x' }, T0 + 999 * MIN), false);
  assert.equal(isPastSubmissionWindow(broken, { duration: 'x' }, T0 + 999 * MIN), false);
});

test('boundary: exactly at the deadline is on time', () => {
  const deployment = { duration: 30 };
  const deadline = T0 + 30 * MIN;
  assert.equal(isPastDeadline(session, deployment, deadline), false);
  assert.equal(isPastDeadline(session, deployment, deadline + 1), true);
});

test('boundary: the latency grace ends exactly at deadline + SUBMISSION_GRACE_MS', () => {
  const deployment = { duration: 30 };
  const deadline = T0 + 30 * MIN;
  assert.equal(SUBMISSION_GRACE_MS, 5000);
  assert.equal(isPastSubmissionWindow(session, deployment, deadline + SUBMISSION_GRACE_MS), false);
  assert.equal(isPastSubmissionWindow(session, deployment, deadline + SUBMISSION_GRACE_MS + 1), true);
});

test('a force-submitted (COMPLETED) or ARCHIVED exam has no grace', () => {
  for (const status of ['COMPLETED', 'ARCHIVED']) {
    const deployment = { duration: 30, endTime: new Date(T0 + 10 * MIN), status };
    assert.equal(isPastSubmissionWindow(session, deployment, T0 + 10 * MIN), false);
    assert.equal(isPastSubmissionWindow(session, deployment, T0 + 10 * MIN + 1), true);
  }
});

test('an admin extension (larger duration) moves the deadline', () => {
  const before = { duration: 30, endTime: new Date(T0 + 30 * MIN) };
  const after = { duration: 40, endTime: new Date(T0 + 40 * MIN) };
  const now = T0 + 35 * MIN;
  assert.equal(isPastSubmissionWindow(session, before, now), true);
  assert.equal(isPastSubmissionWindow(session, after, now), false);
});
