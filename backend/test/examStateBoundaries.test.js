// Phase E — boundary tests for exam state, window and scoring logic.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.ENCRYPTION_KEY ||= 'b'.repeat(64);

const { getDeploymentState, mapToFrontendQuiz } = await import('../src/modules/quizzes/quiz.service.js');
const { getDeploymentWindowState, isCandidateEligible } = await import('../src/shared/utils/examEligibility.js');
const { evaluateAttemptResponses } = await import('../src/modules/exam-sessions/scoring.service.js');
const { encrypt } = await import('../src/shared/utils/encryption.js');

const MIN = 60 * 1000;
const dep = (startOffsetMin, extra = {}) => ({
  _id: 'd1',
  duration: 30,
  startTime: new Date(Date.now() + startOffsetMin * MIN),
  status: 'SCHEDULED',
  quiz: { _id: 'q1', status: 'APPROVED', isActive: true },
  ...extra,
});

describe('getDeploymentState (what examiners/admins see)', () => {
  it('reports the authoring status for DRAFT/REVIEW whatever the time', () => {
    assert.equal(getDeploymentState(dep(-5, { quiz: { status: 'DRAFT' } })), 'DRAFT');
    assert.equal(getDeploymentState(dep(-5, { quiz: { status: 'REVIEW' } })), 'REVIEW');
  });

  it('walks APPROVED → SCHEDULED → UPCOMING → LIVE → COMPLETED around the start time', () => {
    assert.equal(getDeploymentState(dep(0, { startTime: undefined })), 'APPROVED');
    assert.equal(getDeploymentState(dep(30)), 'SCHEDULED');
    assert.equal(getDeploymentState(dep(5)), 'UPCOMING');
    assert.equal(getDeploymentState(dep(-1)), 'LIVE');
    assert.equal(getDeploymentState(dep(-31)), 'COMPLETED');
  });

  it('an explicit endTime wins over start + duration, and COMPLETED/ARCHIVED status wins over time', () => {
    assert.equal(getDeploymentState(dep(-31, { endTime: new Date(Date.now() + 10 * MIN) })), 'LIVE');
    assert.equal(getDeploymentState(dep(-1, { status: 'COMPLETED' })), 'COMPLETED');
    assert.equal(getDeploymentState(dep(-1, { status: 'ARCHIVED' })), 'ARCHIVED');
  });

  it('mapToFrontendQuiz derives endTime from duration and sets isLive/isCompleted', () => {
    const d = dep(-1);
    const mapped = mapToFrontendQuiz(d);
    assert.equal(new Date(mapped.endTime).getTime(), d.startTime.getTime() + 30 * MIN);
    assert.equal(mapped.isLive, true);
    assert.equal(mapped.isCompleted, false);
    assert.equal(mapped.deploymentId, 'd1');
    assert.equal(mapped.quizId, 'q1');
  });
});

describe('getDeploymentWindowState (what gates candidates)', () => {
  const now = new Date('2030-01-01T10:00:00Z');
  const at = (startIso, extra = {}) => ({ duration: 60, startTime: new Date(startIso), status: 'SCHEDULED', ...extra });

  it('is LIVE exactly at the start and at the end instant, COMPLETED one ms later', () => {
    assert.equal(getDeploymentWindowState(at('2030-01-01T10:00:00Z'), now), 'LIVE');
    assert.equal(getDeploymentWindowState(at('2030-01-01T09:00:00Z'), now), 'LIVE');
    assert.equal(getDeploymentWindowState(at('2030-01-01T08:59:59.999Z'), now), 'COMPLETED');
    assert.equal(getDeploymentWindowState(at('2030-01-01T10:00:00.001Z'), now), 'UPCOMING');
  });

  it('pause and completion override the clock; a missing start is UNSCHEDULED', () => {
    assert.equal(getDeploymentWindowState(at('2030-01-01T09:30:00Z', { isPaused: true }), now), 'PAUSED');
    assert.equal(getDeploymentWindowState(at('2030-01-01T09:30:00Z', { status: 'COMPLETED' }), now), 'COMPLETED');
    assert.equal(getDeploymentWindowState({ duration: 60, status: 'SCHEDULED' }, now), 'UNSCHEDULED');
  });
});

describe('isCandidateEligible', () => {
  const candidate = { course: 'c1', branch: 'CSE', semester: 3, section: 'A', universityCampus: 'North' };

  it('treats empty-string and null targeting as "everyone"', () => {
    assert.equal(isCandidateEligible({ branch: '', section: null, quiz: { course: 'c1' } }, candidate), true);
  });

  it('compares semester numerically-as-string and course by id', () => {
    assert.equal(isCandidateEligible({ semester: '3', quiz: { course: { _id: 'c1' } } }, candidate), true);
    assert.equal(isCandidateEligible({ semester: 4, quiz: { course: 'c1' } }, candidate), false);
    assert.equal(isCandidateEligible({ quiz: { course: 'c2' } }, candidate), false);
  });
});

describe('evaluateAttemptResponses boundaries', () => {
  const q = (id, answer, marks = 1, negativeMarks = 0) => ({ _id: id, correctAnswerEncrypted: encrypt(answer), marks, negativeMarks });

  it('equal distribution splits totalMarks over all questions, including unanswered ones', () => {
    const questions = [q('a', '1'), q('b', '1'), q('c', '1')];
    const r = evaluateAttemptResponses({ responses: [{ questionId: 'a', selectedOption: '1' }], questions, quiz: { markDistributionType: 'equal', totalMarks: 10 } });
    assert.ok(Math.abs(r.score - 10 / 3) < 1e-9);
    assert.equal(r.processedResponses.length, 1);
  });

  it('compares answers exactly (case and whitespace matter)', () => {
    const questions = [q('a', 'Paris')];
    const quiz = { markDistributionType: 'individual', totalMarks: 1 };
    assert.equal(evaluateAttemptResponses({ responses: [{ questionId: 'a', selectedOption: 'paris' }], questions, quiz }).totalCorrect, 0);
    assert.equal(evaluateAttemptResponses({ responses: [{ questionId: 'a', selectedOption: 'Paris ' }], questions, quiz }).totalCorrect, 0);
    assert.equal(evaluateAttemptResponses({ responses: [{ questionId: 'a', selectedOption: 'Paris' }], questions, quiz }).totalCorrect, 1);
  });

  it('numeric selectedOption is compared as text', () => {
    const r = evaluateAttemptResponses({ responses: [{ questionId: 'a', selectedOption: 4 }], questions: [q('a', '4', 2)], quiz: { markDistributionType: 'individual' } });
    assert.equal(r.score, 2);
  });

  it('an empty response list scores 0 with no penalties', () => {
    const r = evaluateAttemptResponses({ responses: [], questions: [q('a', '1', 1, 1)], quiz: { markDistributionType: 'individual' } });
    assert.deepEqual([r.score, r.totalCorrect, r.totalIncorrect, r.totalNegativeMarks], [0, 0, 0, 0]);
  });

  it('rejects a response without questionId', () => {
    assert.throws(() => evaluateAttemptResponses({ responses: [{ selectedOption: '1' }], questions: [q('a', '1')], quiz: {} }), (e) => e.statusCode === 400);
  });
});
