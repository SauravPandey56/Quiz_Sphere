// Pure helpers added for the Phase E production-readiness fixes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuizStatus, QUIZ_STATUSES } from '../src/modules/quizzes/quiz.model.js';
import { LEGACY_STATUS_FILTER } from '../src/modules/quizzes/legacyStatusMigration.js';
import { describeMongoTarget, isLocalMongoTarget } from '../src/shared/utils/mongoTarget.js';
import { ACADEMIC_FIELDS } from '../src/modules/users/user.service.js';

test('normalizeQuizStatus keeps workflow states and maps legacy/invalid values to DRAFT', () => {
  for (const s of QUIZ_STATUSES) assert.equal(normalizeQuizStatus(s), s);
  for (const s of [undefined, null, '', 'PUBLISHED', 'approved', 'LIVE', 42, {}]) {
    assert.equal(normalizeQuizStatus(s), 'DRAFT', String(s));
  }
});

test('the legacy migration filter matches exactly the non-workflow statuses', () => {
  assert.deepEqual(LEGACY_STATUS_FILTER, { status: { $nin: ['DRAFT', 'REVIEW', 'APPROVED'] } });
  assert.ok(Object.isFrozen(LEGACY_STATUS_FILTER));
});

test('describeMongoTarget never reveals credentials', () => {
  const cases = [
    ['mongodb+srv://alice:s3cr3t@cluster0.example.net/quizsphere?retryWrites=true', 'mongodb+srv://cluster0.example.net → quizsphere'],
    ['mongodb://127.0.0.1:27017/quizsphere_acceptance', 'mongodb://127.0.0.1:27017 → quizsphere_acceptance'],
    ['mongodb://u:p@h1:27017,h2:27017/db', 'mongodb://h1:27017,h2:27017 → db'],
    ['mongodb://localhost:27017', 'mongodb://localhost:27017 → (default database)'],
  ];
  for (const [uri, expected] of cases) {
    const out = describeMongoTarget(uri);
    assert.equal(out, expected);
    assert.ok(!/s3cr3t|alice|u:p/.test(out));
  }
  assert.equal(describeMongoTarget(''), '(no connection string)');
  assert.equal(describeMongoTarget('postgres://x'), '(unrecognised connection string)');
});

test('isLocalMongoTarget accepts only loopback hosts', () => {
  assert.equal(isLocalMongoTarget('mongodb://127.0.0.1:27017/db'), true);
  assert.equal(isLocalMongoTarget('mongodb://localhost/db'), true);
  assert.equal(isLocalMongoTarget('mongodb://[::1]:27017/db'), true);
  assert.equal(isLocalMongoTarget('mongodb+srv://u:p@cluster0.example.net/db'), false);
  assert.equal(isLocalMongoTarget('mongodb://db.internal:27017/db'), false);
  assert.equal(isLocalMongoTarget('mongodb://localhost:27017,db.internal:27017/db'), false);
  assert.equal(isLocalMongoTarget('mongodb://localhost.evil.com/db'), false);
  assert.equal(isLocalMongoTarget(undefined), false);
});

test('the candidate-locked academic fields are exactly the eligibility targeting fields', () => {
  assert.deepEqual(ACADEMIC_FIELDS, ['universityCampus', 'branch', 'semester', 'section']);
});
