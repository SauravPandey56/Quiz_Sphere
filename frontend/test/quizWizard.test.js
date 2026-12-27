import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_QUIZ, WIZARD_STEPS, quizErrors } from '../src/features/examiner/utils/quizWizard.js';
import { EXAM_PHASE_META, examPhase } from '../src/utils/quizStatus.js';

const valid = { ...EMPTY_QUIZ, title: 'Networks', course: 'c1' };

test('a complete quiz has no errors, with or without an exam window', () => {
  assert.deepEqual(quizErrors(valid), {});
  assert.deepEqual(quizErrors({ ...valid, startTime: '2026-06-01T10:00', endTime: '2026-06-01T11:00' }), {});
});

test('each invalid field is reported, and belongs to a wizard step', () => {
  const errors = quizErrors({ ...EMPTY_QUIZ, title: '  ', duration: 0, totalMarks: '', startTime: '2026-06-01T11:00', endTime: '2026-06-01T11:00' });
  assert.deepEqual(Object.keys(errors).sort(), ['course', 'duration', 'endTime', 'title', 'totalMarks']);
  const covered = WIZARD_STEPS.flatMap((s) => s.fields);
  for (const field of [...Object.keys(errors), 'newCourseName']) assert.ok(covered.includes(field), `${field} blocks no step`);
});

test('a new course needs a name instead of a selection', () => {
  assert.deepEqual(Object.keys(quizErrors({ ...valid, course: '', isNewCourse: true })), ['newCourseName']);
  assert.deepEqual(quizErrors({ ...valid, course: '', isNewCourse: true, newCourseName: 'Physics' }), {});
});

test('examPhase maps the server state, and only for approved quizzes', () => {
  const phase = (q) => examPhase({ status: 'APPROVED', ...q });
  assert.equal(examPhase({ status: 'DRAFT', state: 'DRAFT' }), null);
  assert.equal(phase({ state: 'LIVE' }), 'LIVE');
  assert.equal(phase({ state: 'LIVE', isPaused: true }), 'PAUSED');
  assert.equal(phase({ state: 'UPCOMING' }), 'STARTING');
  assert.equal(phase({ state: 'COMPLETED' }), 'COMPLETED');
  assert.equal(phase({ state: 'APPROVED', startTime: '2026-06-01T10:00' }), 'SCHEDULED');
  assert.equal(phase({ state: 'APPROVED' }), 'UNSCHEDULED');
  for (const state of ['LIVE', 'UPCOMING', 'COMPLETED', 'APPROVED']) assert.ok(EXAM_PHASE_META[phase({ state })]);
});
