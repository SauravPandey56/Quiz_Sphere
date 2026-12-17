// Phase E — frontend logic tests (no DOM).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllQuizzes, QUIZ_PAGE_SIZE } from '../src/services/fetchAllQuizzes.js';
import { isQuizActive, countActiveQuizzes } from '../src/utils/quizStatus.js';
import { attemptBelongsToQuiz, getLiveUnattemptedQuizzes } from '../src/features/candidate/utils/liveExams.js';

const fakeClient = (total, { pagesOverride } = {}) => {
  const calls = [];
  return {
    calls,
    get: async (url, { params }) => {
      calls.push({ url, ...params });
      const start = (params.page - 1) * params.limit;
      const quizzes = Array.from({ length: Math.max(0, Math.min(params.limit, total - start)) }, (_, i) => ({ _id: `q${start + i}` }));
      return { data: { quizzes, page: params.page, pages: pagesOverride ?? Math.ceil(total / params.limit), total } };
    },
  };
};

describe('fetchAllQuizzes', () => {
  it('returns every quiz across pages (the API defaults to 10 per page)', async () => {
    const client = fakeClient(123);
    const all = await fetchAllQuizzes(client);
    assert.equal(all.length, 123);
    assert.equal(new Set(all.map((q) => q._id)).size, 123);
    assert.deepEqual(client.calls.map((c) => c.page), [1, 2, 3]);
    assert.ok(client.calls.every((c) => c.url === '/api/quizzes' && c.limit === QUIZ_PAGE_SIZE));
  });

  it('makes a single request for small lists and handles an empty result', async () => {
    const small = fakeClient(7);
    assert.equal((await fetchAllQuizzes(small)).length, 7);
    assert.equal(small.calls.length, 1);
    const empty = fakeClient(0);
    assert.deepEqual(await fetchAllQuizzes(empty), []);
    assert.equal(empty.calls.length, 1);
  });

  it('tolerates a malformed response and never loops forever', async () => {
    const weird = { get: async () => ({ data: { quizzes: null, pages: 'x' } }) };
    assert.deepEqual(await fetchAllQuizzes(weird), []);
    const runaway = fakeClient(10, { pagesOverride: 1e9 });
    await fetchAllQuizzes(runaway);
    assert.ok(runaway.calls.length <= 200);
  });

  it('propagates request errors so callers can show an error state', async () => {
    await assert.rejects(fetchAllQuizzes({ get: async () => { throw new Error('Network Error'); } }), /Network Error/);
  });
});

describe('quizStatus (dashboard "active" counts)', () => {
  it('counts live, upcoming, scheduled and approved; not draft/review/completed/inactive', () => {
    const quizzes = [
      { state: 'LIVE', isLive: true },
      { state: 'UPCOMING' },
      { state: 'SCHEDULED' },
      { state: 'APPROVED' },
      { state: 'DRAFT', status: 'DRAFT' },
      { state: 'REVIEW', status: 'REVIEW' },
      { state: 'COMPLETED', isCompleted: true },
      { state: 'LIVE', isLive: true, isActive: false },
      null,
    ];
    assert.equal(countActiveQuizzes(quizzes), 4);
    assert.equal(isQuizActive({ state: 'ARCHIVED' }), false);
    assert.equal(countActiveQuizzes('nope'), 0);
  });
});

describe('live exam prompt (LiveExamModal)', () => {
  const now = Date.parse('2030-01-01T10:00:00Z');
  const live = (dep, quiz, extra = {}) => ({
    _id: dep, deploymentId: dep, quizId: quiz, isLive: true,
    startTime: '2030-01-01T09:50:00Z', endTime: '2030-01-01T10:30:00Z', ...extra,
  });
  // Shape returned by GET /api/attempts: quiz._id is the QUIZ id.
  const attempt = (dep, quiz) => ({ deploymentId: dep, quizId: quiz, status: 'completed', quiz: { _id: quiz, deploymentId: dep, quizId: quiz } });

  it('does not prompt for an exam the candidate already completed (regression)', () => {
    const quizzes = [live('dep1', 'quiz1'), live('dep2', 'quiz2')];
    const result = getLiveUnattemptedQuizzes(quizzes, [attempt('dep1', 'quiz1')], now);
    assert.deepEqual(result.map((q) => q._id), ['dep2']);
  });

  it('matches by deployment id or quiz id, never by comparing a quiz id to a deployment id', () => {
    assert.equal(attemptBelongsToQuiz({ quiz: { _id: 'dep1' } }, live('dep1', 'quiz1')), false);
    assert.equal(attemptBelongsToQuiz({ deploymentId: 'dep1' }, live('dep1', 'quiz1')), true);
    assert.equal(attemptBelongsToQuiz({ quizId: 'quiz1' }, live('dep9', 'quiz1')), true);
    assert.equal(attemptBelongsToQuiz({}, live('dep1', 'quiz1')), false);
  });

  it('only prompts inside the live window', () => {
    const quizzes = [
      live('a', 'qa'),
      live('b', 'qb', { startTime: '2030-01-01T10:05:00Z' }),
      live('c', 'qc', { endTime: '2030-01-01T09:59:00Z' }),
      live('d', 'qd', { isLive: false }),
      live('e', 'qe', { endTime: null }),
    ];
    assert.deepEqual(getLiveUnattemptedQuizzes(quizzes, [], now).map((q) => q._id), ['a']);
    assert.deepEqual(getLiveUnattemptedQuizzes(null, null, now), []);
  });
});
