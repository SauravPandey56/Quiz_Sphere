// Phase E critical fixes: E-02 (approval gate), E-03 (server-side deadline),
// E-06 (approval validation) and E-09 (expired attempts are finalized).
// Real Express app + throwaway local MongoDB (see helpers.js).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models, FAKE_ID } from './helpers.js';
import { encrypt } from '../src/shared/utils/encryption.js';
import { SUBMISSION_GRACE_MS } from '../src/modules/exam-sessions/examDeadline.js';

let ctx;
let admin; let examiner; let course;

before(async () => {
  ctx = await startIntegration('critical');
  course = await ctx.createCourse('Critical Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
});
after(async () => { await ctx?.stop(); });

const candidate = (overrides = {}) => ctx.createUser('candidate', { course: course._id, ...overrides });
const answersFor = (exam, picks) => exam.questions.map((q, i) => ({ questionId: q._id.toString(), selectedOption: picks[i] }));
const MIN = 60 * 1000;

// Individual marks with negatives: Q1 +4/-1 (A), Q2 +6/-2 (Y). Max 10.
const markedQuestions = [
  { text: 'Q1?', options: ['A', 'B', 'C'], correctAnswer: 'A', marks: 4, negativeMarks: 1 },
  { text: 'Q2?', options: ['X', 'Y'], correctAnswer: 'Y', marks: 6, negativeMarks: 2 },
];
const markedExam = (extra = {}) => ctx.createExam({
  examiner: examiner.user._id, course: course._id, markDistributionType: 'individual', totalMarks: 10, questions: markedQuestions, ...extra,
});

const startAttempt = async (cand, exam) => {
  const res = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal(res.status, 201, `start failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body._id;
};
// Moves a session's start so that its deadline is `msFromNow` away (negative = passed).
const setDeadlineFromNow = (attemptId, durationMin, msFromNow) => models.ExamSession.updateOne(
  { _id: attemptId }, { startTime: new Date(Date.now() - durationMin * MIN + msFromNow) },
);

// ---------------------------------------------------------------- E-02

test('E-02: DRAFT and REVIEW quizzes are never listed to candidates; APPROVED ones are', async () => {
  const approved = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'APPROVED' });
  const draft = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'DRAFT' });
  const review = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'REVIEW' });
  const cand = await candidate();
  const list = await ctx.api.get('/api/quizzes?limit=100', { token: cand.token });
  assert.equal(list.status, 200);
  const ids = list.body.quizzes.map((q) => q.deploymentId);
  assert.ok(ids.includes(approved.deploymentId), 'approved quiz missing');
  assert.ok(!ids.includes(draft.deploymentId), 'DRAFT quiz listed');
  assert.ok(!ids.includes(review.deploymentId), 'REVIEW quiz listed');
  assert.ok(list.body.quizzes.every((q) => q.status === 'APPROVED'), 'a non-approved quiz was listed');
  // The filter is applied in the query, so paging totals do not count hidden quizzes.
  assert.equal(list.body.total, list.body.quizzes.length);
});

test('E-02: direct API access to an unapproved quiz is refused (details, start, questions)', async () => {
  const cand = await candidate();
  for (const status of ['DRAFT', 'REVIEW']) {
    const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status });
    const details = await ctx.api.get(`/api/quizzes/${exam.deploymentId}`, { token: cand.token });
    assert.equal(details.status, 404, `${status} details: ${details.status}`);
    const byQuizId = await ctx.api.get(`/api/quizzes/${exam.quizId}`, { token: cand.token });
    assert.equal(byQuizId.status, 404, `${status} details by quiz id: ${byQuizId.status}`);
    const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
    assert.equal(start.status, 403, `${status} start: ${start.status}`);
    const legacyStart = await ctx.api.post('/api/attempts', { token: cand.token, body: { quizId: exam.deploymentId } });
    assert.equal(legacyStart.status, 403, `${status} start via quizId alias: ${legacyStart.status}`);
    const questions = await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token });
    assert.equal(questions.status, 403, `${status} questions: ${questions.status}`);
    assert.equal(await models.ExamSession.countDocuments({ examDeployment: exam.deploymentId }), 0);
  }
});

test('E-02: eligibility rules still apply to approved quizzes; examiners and admins still see unapproved ones', async () => {
  const targeted = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { branch: 'CSE' } });
  const other = await candidate({ branch: 'ECE' });
  assert.equal((await ctx.api.post('/api/attempts', { token: other.token, body: { deploymentId: targeted.deploymentId } })).status, 403);
  const match = await candidate({ branch: 'CSE' });
  await startAttempt(match, targeted);

  const draft = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'DRAFT' });
  assert.equal((await ctx.api.get(`/api/quizzes/${draft.deploymentId}`, { token: examiner.token })).status, 200);
  assert.equal((await ctx.api.get(`/api/quizzes/${draft.deploymentId}`, { token: admin.token })).status, 200);
});

// ---------------------------------------------------------------- E-03

test('E-03: a submission before the deadline is scored from the request, with negative marking', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'X']) } });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'submitted');
  assert.equal(res.body.score, 2); // +4 - 2
  assert.equal(res.body.totalCorrect, 1);
  assert.equal(res.body.totalIncorrect, 1);
  assert.equal(res.body.totalNegativeMarks, 2);
  assert.equal(res.body.lateSubmission, undefined);
});

test('E-03: inside the latency grace the request is still scored, marked auto_submitted', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await setDeadlineFromNow(id, 60, -1000); // deadline passed 1 s ago, grace is 5 s
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'auto_submitted');
  assert.equal(res.body.score, 10);
});

test('E-03: after the deadline + grace, new answers are ignored and only the in-time snapshot is scored', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  const saved = await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'X']) } });
  assert.equal(saved.status, 200);
  await setDeadlineFromNow(id, 60, -(SUBMISSION_GRACE_MS + 60 * 1000));

  const lateSave = await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 2, responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(lateSave.status, 400, 'late autosave accepted');

  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'auto_submitted');
  assert.equal(res.body.lateSubmission, true);
  assert.equal(res.body.score, 2, 'late answers were scored'); // snapshot A,X = +4 - 2
  assert.equal(res.body.totalNegativeMarks, 2);
  const stored = await models.ExamSession.findById(id);
  const deadline = new Date(stored.startTime).getTime() + 60 * MIN;
  assert.ok(Math.abs(new Date(stored.endTime).getTime() - deadline) < 1000, 'endTime should be the deadline, not the late arrival');
  assert.deepEqual(stored.responses.map((r) => r.selectedOption), ['A', 'X']);
});

test('E-03: a late submission with no saved answers scores 0, even when the late answers are all correct', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await setDeadlineFromNow(id, 60, -2 * 60 * MIN);
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.status, 200);
  assert.equal(res.body.score, 0);
  assert.equal(res.body.responses.length, 0);
});

test('E-03: the exam window closing (deployment endTime) is a deadline too', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['B', 'Y']) } });
  await models.ExamDeployment.updateOne({ _id: exam.deploymentId }, { endTime: new Date(Date.now() - SUBMISSION_GRACE_MS - 30 * 1000) });
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.body.lateSubmission, true);
  assert.equal(res.body.score, 5); // snapshot B,Y = -1 + 6
});

test('E-03: client-supplied timestamps or scores are ignored', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await setDeadlineFromNow(id, 60, -2 * 60 * MIN);
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, {
    token: cand.token,
    body: { responses: answersFor(exam, ['A', 'Y']), submittedAt: new Date(Date.now() - 90 * MIN), clientTime: Date.now() - 90 * MIN, score: 10, status: 'submitted' },
  });
  assert.equal(res.body.score, 0);
  assert.equal(res.body.status, 'auto_submitted');
});

test('E-03: retries cannot modify a finalized attempt', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  const first = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['B', 'X']) } });
  assert.equal(first.status, 200);
  assert.equal(first.body.score, 0);
  for (let i = 0; i < 3; i += 1) {
    const retry = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
    assert.equal(retry.status, 400);
  }
  const save = await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 9, responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(save.status, 400);
  const stored = await models.ExamSession.findById(id);
  assert.equal(stored.score, 0);
  assert.equal(stored.status, 'submitted');
});

test('E-03: simultaneous submissions finalize exactly once', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  const picks = [['A', 'Y'], ['B', 'X'], ['A', 'X'], ['B', 'Y'], ['C', 'X']];
  const results = await Promise.all(picks.map((p) => ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, p) } })));
  const ok = results.filter((r) => r.status === 200);
  assert.equal(ok.length, 1, `statuses: ${results.map((r) => r.status)}`);
  assert.ok(results.every((r) => r.status === 200 || r.status === 400));
  const stored = await models.ExamSession.findById(id);
  assert.equal(stored.score, ok[0].body.score, 'stored score differs from the accepted submission');
});

test('E-03: another candidate cannot submit or finalize someone else\'s attempt', async () => {
  const exam = await markedExam();
  const owner = await candidate();
  const intruder = await candidate();
  const id = await startAttempt(owner, exam);
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: intruder.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.status, 403);
  await setDeadlineFromNow(id, 60, -2 * 60 * MIN);
  assert.equal((await ctx.api.get(`/api/attempts/${id}`, { token: intruder.token })).status, 403);
  assert.equal((await models.ExamSession.findById(id)).status, 'in_progress', 'unauthorized request finalized the attempt');
});

// ---------------------------------------------------------------- E-06

const makeReviewQuiz = (questions = markedQuestions, extra = {}) => markedExam({ status: 'REVIEW', questions, ...extra });

test('E-06: a valid quiz in REVIEW is approved', async () => {
  const exam = await makeReviewQuiz();
  const res = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/approve`, { token: admin.token });
  assert.equal(res.status, 200);
  assert.equal(res.body.quiz.status, 'APPROVED');
  assert.equal(String((await models.ExamDeployment.findById(exam.deploymentId)).approvedBy), String(admin.user._id));
});

test('E-06: DRAFT, already APPROVED and empty quizzes are rejected with 400', async () => {
  const draft = await markedExam({ status: 'DRAFT' });
  const draftRes = await ctx.api.put(`/api/quizzes/${draft.deploymentId}/approve`, { token: admin.token });
  assert.equal(draftRes.status, 400);
  assert.match(draftRes.body.message, /review/i);
  assert.equal((await models.Quiz.findById(draft.quizId)).status, 'DRAFT');

  const approved = await markedExam({ status: 'APPROVED' });
  assert.equal((await ctx.api.put(`/api/quizzes/${approved.deploymentId}/approve`, { token: admin.token })).status, 400);

  const empty = await makeReviewQuiz([]);
  const emptyRes = await ctx.api.put(`/api/quizzes/${empty.deploymentId}/approve`, { token: admin.token });
  assert.equal(emptyRes.status, 400);
  assert.match(emptyRes.body.message, /zero questions/i);
  assert.equal((await models.Quiz.findById(empty.quizId)).status, 'REVIEW');
});

test('E-06: a stored question that breaks the question rules blocks approval', async () => {
  const exam = await makeReviewQuiz();
  // Bypass the API to plant a question whose correct answer is not an option.
  await models.Question.create({ quiz: exam.quizId, text: 'Broken', options: ['P', 'Q'], correctAnswerEncrypted: encrypt('Z'), marks: 1, negativeMarks: 0 });
  const res = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/approve`, { token: admin.token });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /Question 3 is invalid/);
  assert.equal((await models.Quiz.findById(exam.quizId)).status, 'REVIEW');
});

test('E-06: an inactive quiz or an exam window that already ended cannot be approved', async () => {
  const inactive = await makeReviewQuiz(markedQuestions, { quiz: { isActive: false } });
  assert.equal((await ctx.api.put(`/api/quizzes/${inactive.deploymentId}/approve`, { token: admin.token })).status, 400);

  const ended = await makeReviewQuiz(markedQuestions, { startOffsetMin: -180, duration: 60 });
  const res = await ctx.api.put(`/api/quizzes/${ended.deploymentId}/approve`, { token: admin.token });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /already ended/);
});

test('E-06: only admins can approve; unknown ids give 404', async () => {
  const exam = await makeReviewQuiz();
  assert.equal((await ctx.api.put(`/api/quizzes/${exam.deploymentId}/approve`, { token: examiner.token })).status, 403);
  const cand = await candidate();
  assert.equal((await ctx.api.put(`/api/quizzes/${exam.deploymentId}/approve`, { token: cand.token })).status, 403);
  assert.equal((await ctx.api.put(`/api/quizzes/${FAKE_ID}/approve`, { token: admin.token })).status, 404);
  assert.equal((await models.Quiz.findById(exam.quizId)).status, 'REVIEW');
});

// ---------------------------------------------------------------- E-09

test('E-09: opening an expired attempt finalizes it from the saved answers', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'X']) } });
  await setDeadlineFromNow(id, 60, -10 * MIN);

  const res = await ctx.api.get(`/api/attempts/${id}`, { token: cand.token });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'completed');
  assert.equal(res.body.sessionStatus, 'auto_submitted');
  assert.equal(res.body.autoFinalized, true);
  assert.equal(res.body.score, 2);
  assert.equal(res.body.deadline, undefined);

  // Reopening again is a plain read: same result, no second finalization.
  const again = await ctx.api.get(`/api/attempts/${id}`, { token: cand.token });
  assert.equal(again.body.autoFinalized, undefined);
  assert.equal(again.body.score, 2);
  assert.equal((await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token })).status, 403);
});

test('E-09: simultaneous opens and a late submit finalize once, with one consistent result', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['B', 'Y']) } });
  await setDeadlineFromNow(id, 60, -10 * MIN);
  const reqs = [
    ...Array.from({ length: 4 }, () => ctx.api.get(`/api/attempts/${id}`, { token: cand.token })),
    ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } }),
    ctx.api.get(`/api/attempts/${id}`, { token: admin.token }),
  ];
  const results = await Promise.all(reqs);
  for (const r of results) assert.ok([200, 400].includes(r.status), `unexpected ${r.status}`);
  const stored = await models.ExamSession.findById(id);
  assert.equal(stored.status, 'auto_submitted');
  assert.equal(stored.score, 5); // snapshot B,Y = -1 + 6, never the late A,Y = 10
  for (const r of results.filter((x) => x.status === 200)) assert.equal(r.body.score, 5);
  assert.equal(await models.ExamSession.countDocuments({ examDeployment: exam.deploymentId }), 1);
});

test('E-09: reopening an in-time attempt does not reset the timer', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await setDeadlineFromNow(id, 60, 20 * MIN);
  const first = await ctx.api.get(`/api/attempts/${id}`, { token: cand.token });
  const second = await ctx.api.get(`/api/attempts/${id}`, { token: cand.token });
  assert.equal(first.body.status, 'in-progress');
  assert.equal(first.body.deadline, second.body.deadline);
  const remainingMs = new Date(first.body.deadline).getTime() - new Date(first.body.serverNow).getTime();
  assert.ok(remainingMs > 19 * MIN && remainingMs <= 20 * MIN, `remaining ${remainingMs}`);
  // Restarting returns the same session rather than a fresh one.
  const restart = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.ok([400, 409].includes(restart.status));
  assert.equal(await models.ExamSession.countDocuments({ examDeployment: exam.deploymentId }), 1);
});

test('E-09: an abandoned expired attempt is finalized when the candidate starts a permitted retake', async () => {
  const exam = await markedExam({ deployment: { maxAttempts: 2 } });
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await setDeadlineFromNow(id, 60, -10 * MIN);
  const retake = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal(retake.status, 201);
  assert.notEqual(retake.body._id, id);
  assert.equal((await models.ExamSession.findById(id)).status, 'auto_submitted');
});

test('E-09: in-progress answers and correct answers stay hidden from the candidate', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'X']) } });
  const detail = await ctx.api.get(`/api/attempts/${id}`, { token: cand.token });
  for (const r of detail.body.responses) assert.deepEqual(Object.keys(r).sort(), ['question', 'selectedOption']);
  const questions = await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token });
  assert.equal(questions.status, 200);
  assert.ok(!JSON.stringify(questions.body).includes('correctAnswer'));
});
