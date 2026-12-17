// Phase F (B-1/B-2): indexes for the hot exam queries.
import test from 'node:test';
import assert from 'node:assert/strict';
import Question from '../src/modules/questions/question.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';

const find = (model, name) => model.schema.indexes().find(([, opts]) => opts.name === name);

test('B-1: Question has a { quiz, order } index', () => {
  const idx = find(Question, 'quiz_order');
  assert.ok(idx);
  assert.deepEqual(idx[0], { quiz: 1, order: 1 });
  assert.equal(idx[1].unique, undefined, 'not unique: order may repeat or be missing on legacy questions');
});

test('B-2: ExamSession has non-partial candidate/deployment/status and deployment/status indexes', () => {
  const a = find(ExamSession, 'candidate_deployment_status');
  const b = find(ExamSession, 'deployment_status');
  assert.deepEqual(a?.[0], { candidate: 1, examDeployment: 1, status: 1 });
  assert.deepEqual(b?.[0], { examDeployment: 1, status: 1 });
  for (const [, opts] of [a, b]) {
    assert.equal(opts.unique, undefined, 'performance index must not add a uniqueness rule');
    assert.equal(opts.partialFilterExpression, undefined, 'must cover all statuses (counts include finished attempts)');
  }
});

test('B-2: the existing one-in-progress-attempt unique index is unchanged', () => {
  const idx = ExamSession.schema.indexes().find(([f, o]) => f.candidate === 1 && f.examDeployment === 1 && o.unique === true);
  assert.ok(idx);
  assert.deepEqual(idx[0], { candidate: 1, examDeployment: 1 });
  assert.deepEqual(idx[1].partialFilterExpression, { status: 'in_progress' });
});
