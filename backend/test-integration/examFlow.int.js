// Phase E — HTTP integration: quiz lifecycle, exam sessions, scoring and
// question/answer confidentiality, end to end through the real API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models } from './helpers.js';

let ctx;
let admin; let examiner; let course;

before(async () => {
  ctx = await startIntegration('exam');
  course = await ctx.createCourse('Exam Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
});
after(async () => { await ctx?.stop(); });

const candidate = (overrides = {}) => ctx.createUser('candidate', { course: course._id, ...overrides });
const answersFor = (exam, picks) => exam.questions.map((q, i) => ({ questionId: q._id.toString(), selectedOption: picks[i] }));

test('full lifecycle through the API: create → questions → review → approve → schedule → attempt → result', async () => {
  const soon = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const created = await ctx.api.post('/api/quizzes', {
    token: examiner.token,
    body: { title: 'Lifecycle', course: course._id.toString(), duration: 30, totalMarks: 4, markDistributionType: 'equal', startTime: soon, endTime: new Date(soon.getTime() + 30 * 60000) },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'DRAFT');
  const deploymentId = created.body.deploymentId;
  const quizId = created.body.quizId;

  const reviewEmpty = await ctx.api.put(`/api/quizzes/${deploymentId}/submit-review`, { token: examiner.token });
  assert.equal(reviewEmpty.status, 400, 'zero-question quiz cannot go to review');

  for (const [text, correct] of [['2+2?', '4'], ['3+3?', '6']]) {
    const q = await ctx.api.post(`/api/quizzes/${quizId}/questions`, {
      token: examiner.token, body: { text, options: ['4', '6', '8'], correctAnswer: correct },
    });
    assert.equal(q.status, 201);
    assert.equal(q.body.correctAnswerEncrypted, undefined);
    assert.equal(q.body.correctAnswer, undefined);
  }
  const stored = await models.Question.find({ quiz: quizId });
  assert.equal(stored.length, 2);
  assert.ok(stored.every((q) => /^[0-9a-f]{32}:[0-9a-f]+$/.test(q.correctAnswerEncrypted)), 'answers stored encrypted');

  assert.equal((await ctx.api.put(`/api/quizzes/${deploymentId}/submit-review`, { token: examiner.token })).body.quiz.status, 'REVIEW');
  const locked = await ctx.api.post(`/api/quizzes/${quizId}/questions`, { token: examiner.token, body: { text: 'late', options: ['a', 'b'], correctAnswer: 'a' } });
  assert.equal(locked.status, 403, 'REVIEW quiz is locked for the examiner');

  assert.equal((await ctx.api.put(`/api/quizzes/${deploymentId}/approve`, { token: admin.token })).body.quiz.status, 'APPROVED');
  const now = new Date(Date.now() - 60000);
  const sched = await ctx.api.put(`/api/quizzes/${deploymentId}/schedule`, {
    token: admin.token, body: { startTime: now, endTime: new Date(now.getTime() + 30 * 60000) },
  });
  assert.equal(sched.status, 200);
  assert.equal(sched.body.quiz.state, 'LIVE');

  const cand = await candidate();
  const list = await ctx.api.get('/api/quizzes', { token: cand.token });
  assert.ok(list.body.quizzes.some((q) => q.deploymentId === deploymentId), 'live approved exam is listed for the candidate');

  const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId } });
  assert.equal(start.status, 201);

  const questions = await ctx.api.get(`/api/quizzes/${quizId}/questions`, { token: cand.token });
  assert.equal(questions.status, 200);
  assert.equal(questions.body.length, 2);
  for (const q of questions.body) {
    assert.equal(q.correctAnswerEncrypted, undefined);
    assert.equal(q.correctAnswer, undefined);
  }
  assert.doesNotMatch(questions.text, /correctAnswer/);

  const picks = questions.body.map((q) => ({ questionId: q._id, selectedOption: q.text === '2+2?' ? '4' : '8' }));
  const submit = await ctx.api.post(`/api/attempts/${start.body._id}/submit`, { token: cand.token, body: { responses: picks } });
  assert.equal(submit.status, 200);
  assert.equal(submit.body.score, 2, 'equal distribution: 4 marks / 2 questions, one correct');
  assert.equal(submit.body.totalCorrect, 1);
  assert.equal(submit.body.totalIncorrect, 1);
  assert.equal(submit.body.status, 'submitted');

  const result = await ctx.api.get(`/api/attempts/${start.body._id}`, { token: cand.token });
  assert.equal(result.body.status, 'completed');
  assert.equal(result.body.score, 2);
  const again = await ctx.api.post(`/api/attempts/${start.body._id}/submit`, { token: cand.token, body: { responses: picks } });
  assert.equal(again.status, 400, 'cannot resubmit');
  const retake = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId } });
  assert.equal(retake.status, 400, 'single attempt when retakes are off');
});

test('scoring: individual marks, negative marks, unanswered, and score floor at 0', async () => {
  const exam = await ctx.createExam({
    examiner: examiner.user._id, course: course._id, markDistributionType: 'individual', totalMarks: 9,
    questions: [
      { text: 'a', options: ['1', '2'], correctAnswer: '1', marks: 5, negativeMarks: 2 },
      { text: 'b', options: ['1', '2'], correctAnswer: '1', marks: 3, negativeMarks: 1 },
      { text: 'c', options: ['1', '2'], correctAnswer: '1', marks: 1, negativeMarks: 1 },
    ],
  });
  const c1 = await candidate();
  const s1 = await ctx.api.post('/api/attempts', { token: c1.token, body: { deploymentId: exam.deploymentId } });
  const r1 = await ctx.api.post(`/api/attempts/${s1.body._id}/submit`, { token: c1.token, body: { responses: answersFor(exam, ['1', '2', '']) } });
  assert.equal(r1.body.score, 4, '5 - 1 + 0');
  assert.equal(r1.body.totalNegativeMarks, 1);

  const c2 = await candidate();
  const s2 = await ctx.api.post('/api/attempts', { token: c2.token, body: { deploymentId: exam.deploymentId } });
  const r2 = await ctx.api.post(`/api/attempts/${s2.body._id}/submit`, { token: c2.token, body: { responses: answersFor(exam, ['2', '2', '2']) } });
  assert.equal(r2.body.score, 0, 'floored at zero');
  assert.equal(r2.body.totalNegativeMarks, 4);
});

test('score manipulation: client-sent score/isCorrect/marks fields are ignored; foreign or duplicate questions rejected', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const other = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  const id = start.body._id;

  const foreign = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: [{ questionId: other.questions[0]._id, selectedOption: 'A' }] } });
  assert.equal(foreign.status, 400);
  const dup = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: [{ questionId: exam.questions[0]._id, selectedOption: 'A' }, { questionId: exam.questions[0]._id, selectedOption: 'A' }] } });
  assert.equal(dup.status, 400);
  const notArray = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: { $gt: '' } } });
  assert.equal(notArray.status, 400);

  const forged = await ctx.api.post(`/api/attempts/${id}/submit`, {
    token: cand.token,
    body: { score: 999, status: 'submitted', responses: exam.questions.map((q) => ({ questionId: q._id, selectedOption: 'wrong', isCorrect: true, marksAwarded: 50 })) },
  });
  assert.equal(forged.status, 200);
  assert.equal(forged.body.score, 0);
  assert.equal(forged.body.totalCorrect, 0);
  const saved = await models.ExamSession.findById(id);
  assert.equal(saved.score, 0);
  assert.ok(saved.responses.every((r) => r.isCorrect === false && r.marksAwarded === 0));
});

test('candidate eligibility: other course, branch or section cannot view or start the exam', async () => {
  const otherCourse = await ctx.createCourse();
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { branch: 'CSE', section: 'A' } });
  const wrongCourse = await ctx.createUser('candidate', { course: otherCourse._id, branch: 'CSE', section: 'A' });
  const wrongBranch = await candidate({ branch: 'ECE', section: 'A' });
  const ok = await candidate({ branch: 'CSE', section: 'A' });
  for (const c of [wrongCourse, wrongBranch]) {
    assert.equal((await ctx.api.get(`/api/quizzes/${exam.deploymentId}`, { token: c.token })).status, 403);
    assert.equal((await ctx.api.post('/api/attempts', { token: c.token, body: { deploymentId: exam.deploymentId } })).status, 403);
    const list = await ctx.api.get('/api/quizzes?limit=100', { token: c.token });
    assert.ok(!list.body.quizzes.some((q) => q.deploymentId === exam.deploymentId));
  }
  assert.equal((await ctx.api.post('/api/attempts', { token: ok.token, body: { deploymentId: exam.deploymentId } })).status, 201);
});

test('exam window: upcoming, ended, paused and inactive exams cannot be started; questions stay hidden', async () => {
  const upcoming = await ctx.createExam({ examiner: examiner.user._id, course: course._id, startOffsetMin: 30 });
  const ended = await ctx.createExam({ examiner: examiner.user._id, course: course._id, startOffsetMin: -120, duration: 60 });
  const paused = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { isPaused: true } });
  const inactive = await ctx.createExam({ examiner: examiner.user._id, course: course._id, quiz: { isActive: false } });
  const cand = await candidate();
  for (const [label, exam] of Object.entries({ upcoming, ended, paused, inactive })) {
    const res = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
    assert.ok([400, 404].includes(res.status), `${label}: got ${res.status}`);
    const qs = await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token });
    assert.equal(qs.status, 403, `${label} questions`);
  }
  assert.equal(await models.ExamSession.countDocuments({ candidate: cand.user._id }), 0);
});

test('questions are hidden from a candidate without an in-progress session, even for a live exam', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  assert.equal((await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token })).status, 403);
  assert.equal((await ctx.api.get(`/api/quizzes/${exam.deploymentId}/questions`, { token: cand.token })).status, 403);
});

test('in-progress attempt detail never exposes isCorrect/marksAwarded to the candidate', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  const save = await ctx.api.patch(`/api/attempts/${start.body._id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'X']) } });
  assert.equal(save.status, 200);
  const detail = await ctx.api.get(`/api/attempts/${start.body._id}`, { token: cand.token });
  assert.equal(detail.body.status, 'in-progress');
  for (const r of detail.body.responses) {
    assert.deepEqual(Object.keys(r).sort(), ['question', 'selectedOption']);
  }
});

test('autosave: stale sequence is 409 and does not overwrite; save after submit is rejected', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  const { body: { _id: id } } = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal((await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 5, responses: answersFor(exam, ['A', 'Y']) } })).status, 200);
  assert.equal((await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 4, responses: answersFor(exam, ['B', 'X']) } })).status, 409);
  const saved = await models.ExamSession.findById(id);
  assert.deepEqual(saved.responses.map((r) => r.selectedOption), ['A', 'Y']);
  await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal((await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 6, responses: [] } })).status, 400);
});

test('concurrent start requests create exactly one in-progress session', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { allowRetake: true } });
  const cand = await candidate();
  const results = await Promise.all(Array.from({ length: 5 }, () => ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })));
  const statuses = results.map((r) => r.status).sort();
  assert.equal(statuses.filter((s) => s === 201).length, 1, `statuses: ${statuses}`);
  assert.ok(statuses.every((s) => s === 201 || s === 409), `statuses: ${statuses}`);
  assert.equal(await models.ExamSession.countDocuments({ candidate: cand.user._id, status: 'in_progress' }), 1);
});

test('retakes: allowRetake gives exactly two attempts', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { allowRetake: true } });
  const cand = await candidate();
  for (let i = 0; i < 2; i += 1) {
    const s = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
    assert.equal(s.status, 201, `attempt ${i + 1}`);
    await ctx.api.post(`/api/attempts/${s.body._id}/submit`, { token: cand.token, body: { responses: [] } });
  }
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 400);
});

test('active session blocks every question mutation, for examiner (granted) and admin', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, quiz: { updatePermissionStatus: 'granted' } });
  const cand = await candidate();
  await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  const q = exam.quizId;
  const qid = exam.questions[0]._id.toString();
  const valid = { text: 'changed', options: ['A', 'B'], correctAnswer: 'B' };
  for (const user of [examiner, admin]) {
    const t = user.token;
    assert.equal((await ctx.api.post(`/api/quizzes/${q}/questions`, { token: t, body: valid })).status, 409);
    assert.equal((await ctx.api.put(`/api/quizzes/${q}/questions/${qid}`, { token: t, body: valid })).status, 409);
    assert.equal((await ctx.api.delete(`/api/quizzes/${q}/questions/${qid}`, { token: t })).status, 409);
    assert.equal((await ctx.api.post(`/api/quizzes/${q}/questions/${qid}/duplicate`, { token: t })).status, 409);
    assert.equal((await ctx.api.post(`/api/quizzes/${q}/questions/bulk`, { token: t, body: { questions: [valid] } })).status, 409);
    const ids = exam.questions.map((x) => x._id.toString()).reverse();
    assert.equal((await ctx.api.put(`/api/quizzes/${q}/questions/reorder`, { token: t, body: { questionIds: ids } })).status, 409);
  }
  const after = await models.Question.find({ quiz: q });
  assert.equal(after.length, 2);
  assert.ok(after.every((x) => x.text !== 'changed' && x.order === undefined));
});

test('Phase D through HTTP: duplicate, reorder and bulk persist; candidate sees saved order', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'DRAFT', startOffsetMin: -1 });
  const q = exam.quizId;
  const [first, second] = exam.questions.map((x) => x._id.toString());

  const dup = await ctx.api.post(`/api/quizzes/${q}/questions/${first}/duplicate`, { token: examiner.token });
  assert.equal(dup.status, 201);
  assert.notEqual(dup.body._id, first);
  assert.equal(dup.body.correctAnswerEncrypted, undefined);
  let list = (await ctx.api.get(`/api/quizzes/${q}/questions`, { token: examiner.token })).body.map((x) => x._id);
  assert.deepEqual(list, [first, dup.body._id, second]);

  const reordered = [second, first, dup.body._id];
  assert.equal((await ctx.api.put(`/api/quizzes/${q}/questions/reorder`, { token: examiner.token, body: { questionIds: reordered } })).status, 200);
  assert.equal((await ctx.api.put(`/api/quizzes/${q}/questions/reorder`, { token: examiner.token, body: { questionIds: [second, first] } })).status, 409, 'stale list');

  const bulk = await ctx.api.post(`/api/quizzes/${q}/questions/bulk`, {
    token: examiner.token,
    body: { questions: [{ text: 'B1', options: ['a', 'b'], correctAnswer: 'a' }, { text: 'B2', options: ['a', 'b'], correctAnswer: 'z' }] },
  });
  assert.equal(bulk.status, 400, 'one invalid entry imports nothing');
  assert.equal(bulk.body.errors?.[0]?.index, 1);
  assert.equal(await models.Question.countDocuments({ quiz: q }), 3);
  const bulkOk = await ctx.api.post(`/api/quizzes/${q}/questions/bulk`, { token: examiner.token, body: { questions: [{ text: 'B1', options: ['a', 'b'], correctAnswer: 'a' }] } });
  assert.equal(bulkOk.status, 201);
  list = (await ctx.api.get(`/api/quizzes/${q}/questions`, { token: examiner.token })).body.map((x) => x._id);
  assert.deepEqual(list.slice(0, 3), reordered);
  assert.equal(list.length, 4);

  // The copy is scored with the original's answer.
  const dupDoc = await models.Question.findById(dup.body._id);
  const origDoc = await models.Question.findById(first);
  assert.equal(dupDoc.correctAnswerEncrypted, origDoc.correctAnswerEncrypted);
});

test('lifecycle bypass: a DRAFT (never approved) quiz with a live start time cannot be taken by candidates', async () => {
  const draft = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'DRAFT' });
  const review = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'REVIEW' });
  const cand = await candidate();
  for (const [label, exam] of Object.entries({ draft, review })) {
    const list = await ctx.api.get('/api/quizzes?limit=100', { token: cand.token });
    assert.ok(!list.body.quizzes.some((q) => q.deploymentId === exam.deploymentId), `${label} listed to candidate`);
    const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
    assert.ok(start.status >= 400, `${label}: candidate started an unapproved exam (${start.status})`);
  }
});

test('late submission: answers changed after the time limit are not scored', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, startOffsetMin: -50, duration: 60 });
  const cand = await candidate();
  const { body: { _id: id } } = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 1, responses: answersFor(exam, ['B', 'X']) } });
  // Simulate the candidate keeping the page open long after their 60 minutes.
  await models.ExamSession.updateOne({ _id: id }, { startTime: new Date(Date.now() - 3 * 60 * 60 * 1000) });
  await models.ExamDeployment.updateOne({ _id: exam.deploymentId }, { endTime: new Date(Date.now() - 2 * 60 * 60 * 1000) });
  const res = await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } });
  assert.equal(res.body?.status, 'auto_submitted');
  assert.equal(res.body?.score, 0, 'late answers (all correct) must not replace the last in-time snapshot (all wrong)');
});

test('admin extend: a numeric string or invalid value does not corrupt the exam duration', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, duration: 60 });
  const res = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/extend`, { token: admin.token, body: { extensionMinutes: '5' } });
  const dep = await models.ExamDeployment.findById(exam.deploymentId);
  assert.ok(res.status === 200 || res.status === 400, `status ${res.status}`);
  assert.ok(dep.duration === 65 || dep.duration === 60, `duration became ${dep.duration}`);
  const bad = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/extend`, { token: admin.token, body: { extensionMinutes: 'abc' } });
  assert.equal(bad.status, 400);
});

test('admin approve: only a quiz in REVIEW can be approved', async () => {
  const draft = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'DRAFT', questions: [] });
  const res = await ctx.api.put(`/api/quizzes/${draft.deploymentId}/approve`, { token: admin.token });
  assert.equal(res.status, 400, `approving an empty DRAFT returned ${res.status}`);
});

test('eligibility: a candidate cannot gain access to another branch\'s exam by editing their own profile', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { branch: 'CSE' } });
  const cand = await candidate({ branch: 'ECE' });
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 403);
  const edit = await ctx.api.put('/api/users/profile', { token: cand.token, body: { branch: 'CSE' } });
  // E-07 fix: the self-edit is refused outright (admin-only correction).
  assert.equal(edit.status, 403);
  const retry = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal(retry.status, 403, 'self-edited branch granted access to a CSE-only exam');
});
