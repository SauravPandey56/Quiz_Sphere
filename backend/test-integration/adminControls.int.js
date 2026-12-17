// Phase E — HTTP integration: admin exam controls, update-permission flow,
// reporting endpoints and cascade delete.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models } from './helpers.js';

let ctx;
let admin; let examiner; let course;

before(async () => {
  ctx = await startIntegration('admin');
  course = await ctx.createCourse('Admin Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
});
after(async () => { await ctx?.stop(); });

const candidate = () => ctx.createUser('candidate', { course: course._id });

test('update-permission flow: request → grant lets the examiner edit once → lock returns', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'APPROVED', startOffsetMin: 120 });
  const d = exam.deploymentId;
  assert.equal((await ctx.api.put(`/api/quizzes/${d}`, { token: examiner.token, body: { title: 'Edited' } })).status, 403);

  const req = await ctx.api.post(`/api/quizzes/${d}/request-update`, { token: examiner.token, body: { message: 'Fix typo' } });
  assert.equal(req.status, 200);
  assert.equal(req.body.quiz.updatePermissionStatus, 'pending');

  const bad = await ctx.api.post(`/api/quizzes/${d}/handle-permission`, { token: admin.token, body: { status: 'superuser' } });
  assert.equal(bad.status, 400, 'unknown permission status is a 400');

  const grant = await ctx.api.post(`/api/quizzes/${d}/handle-permission`, { token: admin.token, body: { status: 'granted' } });
  assert.equal(grant.body.quiz.updatePermissionStatus, 'granted');
  assert.equal((await models.Quiz.findById(exam.quizId)).lastUpdatePermittedBy.toString(), admin.id);

  const edit = await ctx.api.put(`/api/quizzes/${d}`, { token: examiner.token, body: { title: 'Edited' } });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.title, 'Edited');
  assert.equal(edit.body.updatePermissionStatus, 'none', 'permission is single-use');
  assert.equal((await ctx.api.put(`/api/quizzes/${d}`, { token: examiner.token, body: { title: 'Again' } })).status, 403);
});

test('pause blocks starting and question access; resume restores it', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  const paused = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/pause`, { token: admin.token });
  assert.equal(paused.body.quiz.isPaused, true);
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 400);
  await ctx.api.put(`/api/quizzes/${exam.deploymentId}/pause`, { token: admin.token });
  const start = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal(start.status, 201);
  await ctx.api.put(`/api/quizzes/${exam.deploymentId}/pause`, { token: admin.token });
  assert.equal((await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token })).status, 403, 'questions hidden while paused');
});

test('broadcast reaches the candidate\'s attempt view', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const cand = await candidate();
  const { body: attempt } = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  const sent = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/broadcast`, { token: admin.token, body: { message: 'Ten minutes left' } });
  assert.equal(sent.status, 200);
  const view = await ctx.api.get(`/api/attempts/${attempt._id}`, { token: cand.token });
  assert.equal(view.body.quiz.broadcastMessage, 'Ten minutes left');
});

test('force-submit ends the exam window: no new starts, autosave refused', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const c1 = await candidate();
  const c2 = await candidate();
  const { body: attempt } = await ctx.api.post('/api/attempts', { token: c1.token, body: { deploymentId: exam.deploymentId } });
  const forced = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/force-submit`, { token: admin.token });
  assert.equal(forced.status, 200);
  assert.equal(forced.body.quiz.isCompleted, true);
  assert.equal((await ctx.api.post('/api/attempts', { token: c2.token, body: { deploymentId: exam.deploymentId } })).status, 400);
  const save = await ctx.api.patch(`/api/attempts/${attempt._id}/save`, { token: c1.token, body: { clientSeq: 1, responses: [] } });
  assert.equal(save.status, 400);
});

test('postpone moves the window; the candidate can no longer start', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const later = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const res = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/postpone`, { token: admin.token, body: { startTime: later, endTime: new Date(later.getTime() + 3600000) } });
  assert.equal(res.status, 200);
  assert.equal(new Date(res.body.quiz.startTime).getTime(), later.getTime());
  const cand = await candidate();
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 400);
});

test('reports: global performance (admin), leaderboard and examiner stats reflect submitted attempts', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, totalMarks: 10 });
  const cand = await candidate();
  const { body: attempt } = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  await ctx.api.post(`/api/attempts/${attempt._id}/submit`, {
    token: cand.token,
    body: { responses: [{ questionId: exam.questions[0]._id, selectedOption: 'A' }] },
  });

  const perf = await ctx.api.get('/api/users/performance', { token: admin.token });
  assert.equal(perf.status, 200);
  const row = perf.body.find((p) => p._id === attempt._id);
  assert.equal(row.score, 5);
  assert.equal(row.status, 'completed');
  assert.equal(row.candidate.password, undefined);

  const board = await ctx.api.get('/api/attempts/leaderboard', { token: cand.token });
  assert.ok(board.body.some((b) => b._id === attempt._id && b.score === 5));

  const stats = await ctx.api.get('/api/quizzes/examiner-stats', { token: examiner.token });
  assert.ok(stats.body.totalAttempts >= 1);
  assert.ok(stats.body.totalStudents >= 1);
  const other = await ctx.createUser('examiner');
  const otherStats = await ctx.api.get('/api/quizzes/examiner-stats', { token: other.token });
  assert.deepEqual(otherStats.body, { totalStudents: 0, totalAttempts: 0, avgScore: '0%' });
});

test('admin delete cascades to quiz and questions; other quizzes untouched', async () => {
  const doomed = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  const kept = await ctx.createExam({ examiner: examiner.user._id, course: course._id });
  assert.equal((await ctx.api.delete(`/api/quizzes/${doomed.deploymentId}`, { token: admin.token })).status, 200);
  assert.equal(await models.ExamDeployment.countDocuments({ _id: doomed.deploymentId }), 0);
  assert.equal(await models.Quiz.countDocuments({ _id: doomed.quizId }), 0);
  assert.equal(await models.Question.countDocuments({ quiz: doomed.quizId }), 0);
  assert.equal(await models.Question.countDocuments({ quiz: kept.quizId }), 2);
  assert.equal((await ctx.api.delete(`/api/quizzes/${doomed.deploymentId}`, { token: admin.token })).status, 404);
});

test('schedule and postpone reject an end time before the start, and unparseable dates', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, status: 'APPROVED', startOffsetMin: 120 });
  const start = new Date(Date.now() + 2 * 3600000);
  const res = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/schedule`, { token: examiner.token, body: { startTime: start, endTime: new Date(start.getTime() - 3600000) } });
  assert.equal(res.status, 400);
  const garbage = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/schedule`, { token: examiner.token, body: { startTime: 'not a date' } });
  assert.equal(garbage.status, 400);
  const post = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/postpone`, { token: admin.token, body: { endTime: new Date(Date.now() - 86400000) } });
  assert.equal(post.status, 400, 'postponed end before the existing start');
  const dep = await models.ExamDeployment.findById(exam.deploymentId);
  assert.ok(dep.endTime > dep.startTime, 'stored window unchanged');
});
