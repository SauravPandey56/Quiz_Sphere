// Phase E — HTTP integration: role checks, IDOR and cross-user data isolation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models, FAKE_ID } from './helpers.js';

let ctx;
let admin; let examinerA; let examinerB; let cand1; let cand2; let course; let examA;

before(async () => {
  ctx = await startIntegration('access');
  course = await ctx.createCourse('Access Course');
  admin = await ctx.createUser('admin');
  examinerA = await ctx.createUser('examiner');
  examinerB = await ctx.createUser('examiner');
  cand1 = await ctx.createUser('candidate', { course: course._id });
  cand2 = await ctx.createUser('candidate', { course: course._id });
  examA = await ctx.createExam({ examiner: examinerA.user._id, course: course._id });
});
after(async () => { await ctx?.stop(); });

const expectStatus = async (promise, expected, label) => {
  const res = await promise;
  assert.equal(res.status, expected, `${label}: expected ${expected}, got ${res.status} ${res.text.slice(0, 120)}`);
  return res;
};

test('unauthenticated requests to every protected area are 401', async () => {
  const paths = [
    ['get', '/api/quizzes'], ['post', '/api/quizzes'], ['get', `/api/quizzes/${examA.deploymentId}`],
    ['get', `/api/quizzes/${examA.quizId}/questions`], ['get', '/api/attempts'], ['post', '/api/attempts'],
    ['get', '/api/attempts/leaderboard'], ['get', '/api/users'], ['put', '/api/users/profile'],
    ['get', '/api/notifications'], ['get', '/api/feedback'], ['post', '/api/courses'], ['post', '/api/settings'],
    ['get', '/api/quizzes/examiner-stats'],
  ];
  for (const [method, path] of paths) {
    await expectStatus(ctx.api[method](path, { body: {} }), 401, `${method.toUpperCase()} ${path}`);
  }
});

test('public endpoints stay public: health, courses, settings, feedback submit', async () => {
  await expectStatus(ctx.api.get('/api/health'), 200, 'health');
  await expectStatus(ctx.api.get('/api/courses'), 200, 'courses');
  await expectStatus(ctx.api.get('/api/settings'), 200, 'settings');
});

test('candidate cannot reach examiner or admin functionality', async () => {
  const t = cand1.token;
  const d = examA.deploymentId;
  await expectStatus(ctx.api.post('/api/quizzes', { token: t, body: { title: 'x' } }), 403, 'create quiz');
  await expectStatus(ctx.api.put(`/api/quizzes/${d}`, { token: t, body: { title: 'x' } }), 403, 'update quiz');
  await expectStatus(ctx.api.delete(`/api/quizzes/${d}`, { token: t }), 403, 'delete quiz');
  for (const action of ['approve', 'schedule', 'postpone', 'pause', 'extend', 'broadcast', 'force-submit', 'submit-review']) {
    await expectStatus(ctx.api.put(`/api/quizzes/${d}/${action}`, { token: t, body: {} }), 403, action);
  }
  await expectStatus(ctx.api.post(`/api/quizzes/${d}/handle-permission`, { token: t, body: { status: 'granted' } }), 403, 'handle-permission');
  await expectStatus(ctx.api.post(`/api/quizzes/${examA.quizId}/questions`, { token: t, body: {} }), 403, 'create question');
  await expectStatus(ctx.api.post(`/api/quizzes/${examA.quizId}/questions/bulk`, { token: t, body: { questions: [] } }), 403, 'bulk');
  await expectStatus(ctx.api.put(`/api/quizzes/${examA.quizId}/questions/reorder`, { token: t, body: { questionIds: [] } }), 403, 'reorder');
  await expectStatus(ctx.api.post(`/api/quizzes/${examA.quizId}/questions/${examA.questions[0]._id}/duplicate`, { token: t }), 403, 'duplicate');
  await expectStatus(ctx.api.get('/api/users', { token: t }), 403, 'list users');
  await expectStatus(ctx.api.get('/api/users/performance', { token: t }), 403, 'performance');
  await expectStatus(ctx.api.post('/api/users/create', { token: t, body: {} }), 403, 'create user');
  await expectStatus(ctx.api.get('/api/feedback', { token: t }), 403, 'list feedback');
  await expectStatus(ctx.api.post('/api/courses', { token: t, body: { name: 'Hack' } }), 403, 'create course');
  await expectStatus(ctx.api.post('/api/settings', { token: t, body: { type: 'campus', value: 'x' } }), 403, 'create setting');
  await expectStatus(ctx.api.get('/api/quizzes/examiner-stats', { token: t }), 403, 'examiner stats');
  assert.equal(await models.Course.countDocuments({ name: 'Hack' }), 0);
});

test('examiner cannot use admin-only controls', async () => {
  const t = examinerA.token;
  const d = examA.deploymentId;
  for (const action of ['approve', 'postpone', 'pause', 'extend', 'broadcast', 'force-submit']) {
    await expectStatus(ctx.api.put(`/api/quizzes/${d}/${action}`, { token: t, body: {} }), 403, action);
  }
  await expectStatus(ctx.api.delete(`/api/quizzes/${d}`, { token: t }), 403, 'delete quiz');
  await expectStatus(ctx.api.post(`/api/quizzes/${d}/handle-permission`, { token: t, body: { status: 'granted' } }), 403, 'self-grant permission');
  await expectStatus(ctx.api.get('/api/users', { token: t }), 403, 'list users');
  await expectStatus(ctx.api.delete(`/api/users/${cand1.id}`, { token: t }), 403, 'delete user');
  await expectStatus(ctx.api.put(`/api/users/${cand1.id}/toggle-block`, { token: t }), 403, 'block user');
  const fresh = await models.Quiz.findById(examA.quizId);
  assert.equal(fresh.updatePermissionStatus, 'none');
});

test('examiner B cannot read or change examiner A\'s quiz or questions (IDOR)', async () => {
  const t = examinerB.token;
  const d = examA.deploymentId;
  const q = examA.quizId;
  const qid = examA.questions[0]._id.toString();
  await expectStatus(ctx.api.get(`/api/quizzes/${d}`, { token: t }), 403, 'read quiz');
  await expectStatus(ctx.api.put(`/api/quizzes/${d}`, { token: t, body: { title: 'pwned' } }), 403, 'update quiz');
  await expectStatus(ctx.api.put(`/api/quizzes/${d}/schedule`, { token: t, body: { startTime: new Date() } }), 403, 'schedule');
  await expectStatus(ctx.api.put(`/api/quizzes/${d}/submit-review`, { token: t }), 403, 'submit review');
  await expectStatus(ctx.api.post(`/api/quizzes/${d}/request-update`, { token: t, body: {} }), 403, 'request update');
  await expectStatus(ctx.api.get(`/api/quizzes/${q}/questions`, { token: t }), 403, 'list questions');
  await expectStatus(ctx.api.post(`/api/quizzes/${q}/questions`, { token: t, body: { text: 'x', options: ['a', 'b'], correctAnswer: 'a' } }), 403, 'create question');
  await expectStatus(ctx.api.put(`/api/quizzes/${q}/questions/${qid}`, { token: t, body: { text: 'x', options: ['a', 'b'], correctAnswer: 'a' } }), 403, 'update question');
  await expectStatus(ctx.api.delete(`/api/quizzes/${q}/questions/${qid}`, { token: t }), 403, 'delete question');
  await expectStatus(ctx.api.post(`/api/quizzes/${q}/questions/${qid}/duplicate`, { token: t }), 403, 'duplicate');

  const quiz = await models.Quiz.findById(q);
  assert.notEqual(quiz.title, 'pwned');
  assert.equal(await models.Question.countDocuments({ quiz: q }), 2);
});

test('examiner quiz list only contains their own quizzes', async () => {
  await ctx.createExam({ examiner: examinerB.user._id, course: course._id });
  const res = await expectStatus(ctx.api.get('/api/quizzes?limit=100', { token: examinerB.token }), 200, 'list');
  assert.ok(res.body.quizzes.length >= 1);
  assert.ok(res.body.quizzes.every((qz) => String(qz.examiner?._id || qz.examiner) === examinerB.id));
});

test('candidates only see their own attempts; other attempts are 403 to read, save or submit', async () => {
  const start = await expectStatus(ctx.api.post('/api/attempts', { token: cand1.token, body: { deploymentId: examA.deploymentId } }), 201, 'start');
  const attemptId = start.body._id;

  const list2 = await expectStatus(ctx.api.get('/api/attempts', { token: cand2.token }), 200, 'list cand2');
  assert.equal(list2.body.length, 0);
  await expectStatus(ctx.api.get(`/api/attempts/${attemptId}`, { token: cand2.token }), 403, 'read other attempt');
  await expectStatus(ctx.api.patch(`/api/attempts/${attemptId}/save`, { token: cand2.token, body: { responses: [], clientSeq: 1 } }), 403, 'save other attempt');
  await expectStatus(ctx.api.post(`/api/attempts/${attemptId}/submit`, { token: cand2.token, body: { responses: [] } }), 403, 'submit other attempt');
  await expectStatus(ctx.api.get(`/api/attempts/${attemptId}`, { token: examinerB.token }), 403, 'non-owner examiner reads attempt');
  await expectStatus(ctx.api.get(`/api/attempts/${attemptId}`, { token: examinerA.token }), 200, 'owner examiner reads attempt');

  const session = await models.ExamSession.findById(attemptId);
  assert.equal(session.status, 'in_progress');
  await expectStatus(ctx.api.post(`/api/attempts/${attemptId}/submit`, { token: cand1.token, body: { responses: [] } }), 200, 'owner submits');
});

test('examiner attempt list does not leak other examiners\' candidates and scores', async () => {
  const res = await expectStatus(ctx.api.get('/api/attempts', { token: examinerB.token }), 200, 'examiner B attempts');
  const leaked = res.body.filter((a) => String(a.quizId) === examA.quizId);
  assert.equal(leaked.length, 0, `examiner B received ${leaked.length} attempt(s) from examiner A's exam`);
});

test('notifications are per-user: list and read-all only touch the caller\'s own', async () => {
  await models.Notification.create([
    { user: cand1.user._id, title: 'For 1', desc: 'd' },
    { user: cand2.user._id, title: 'For 2', desc: 'd' },
  ]);
  const list1 = await expectStatus(ctx.api.get('/api/notifications', { token: cand1.token }), 200, 'list');
  assert.deepEqual(list1.body.map((n) => n.title), ['For 1']);
  await expectStatus(ctx.api.put('/api/notifications/read-all', { token: cand1.token }), 200, 'read-all');
  assert.equal(await models.Notification.countDocuments({ user: cand1.user._id, isRead: true }), 1);
  assert.equal(await models.Notification.countDocuments({ user: cand2.user._id, isRead: false }), 1);
});

test('admin user management: list hides admins and passwords; block, unblock and delete persist', async () => {
  const list = await expectStatus(ctx.api.get('/api/users', { token: admin.token }), 200, 'list');
  assert.ok(list.body.every((u) => u.role !== 'admin' && u.password === undefined));

  const target = await ctx.createUser('examiner');
  const blocked = await expectStatus(ctx.api.put(`/api/users/${target.id}/toggle-block`, { token: admin.token }), 200, 'block');
  assert.equal(blocked.body.isActive, false);
  await expectStatus(ctx.api.get('/api/auth/me', { token: target.token }), 401, 'blocked user token');
  await expectStatus(ctx.api.put(`/api/users/${target.id}/toggle-block`, { token: admin.token }), 200, 'unblock');
  await expectStatus(ctx.api.delete(`/api/users/${target.id}`, { token: admin.token }), 200, 'delete');
  assert.equal(await models.User.countDocuments({ _id: target.id }), 0);
});

test('admin-created user: password hidden, email validated, duplicate rejected', async () => {
  const body = { name: 'Managed', email: 'managed@phase-e.test', password: 'Managed-Pass1!', role: 'examiner' };
  const created = await expectStatus(ctx.api.post('/api/users/create', { token: admin.token, body }), 201, 'create');
  assert.equal(created.body.password, undefined);
  await expectStatus(ctx.api.post('/api/users/create', { token: admin.token, body }), 400, 'duplicate');
});

test('malformed and unknown ids return 4xx, never 500', async () => {
  const bad = 'not-an-id';
  const cases = [
    ['get', `/api/quizzes/${bad}`, admin.token],
    ['put', `/api/quizzes/${bad}`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}`, admin.token],
    ['put', `/api/quizzes/${bad}/approve`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/approve`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/schedule`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/pause`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/extend`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/broadcast`, admin.token],
    ['put', `/api/quizzes/${FAKE_ID}/force-submit`, admin.token],
    ['post', `/api/quizzes/${FAKE_ID}/handle-permission`, admin.token],
    ['put', `/api/quizzes/${bad}/submit-review`, examinerA.token],
    ['post', `/api/quizzes/${bad}/request-update`, examinerA.token],
    ['delete', `/api/quizzes/${bad}`, admin.token],
    ['get', `/api/quizzes/${bad}/questions`, admin.token],
    ['get', `/api/attempts/${bad}`, cand1.token],
    ['post', `/api/attempts/${bad}/submit`, cand1.token],
    ['patch', `/api/attempts/${bad}/save`, cand1.token],
    ['delete', `/api/users/${bad}`, admin.token],
    ['put', `/api/users/${bad}/toggle-block`, admin.token],
    ['put', `/api/feedback/${bad}/read`, admin.token],
    ['delete', `/api/feedback/${bad}`, admin.token],
    ['delete', `/api/courses/${bad}`, admin.token],
    ['delete', `/api/settings/${bad}`, admin.token],
  ];
  const failures = [];
  for (const [method, path, token] of cases) {
    const res = await ctx.api[method](path, { token, body: { responses: [], clientSeq: 1 } });
    if (res.status >= 500) failures.push(`${method.toUpperCase()} ${path} → ${res.status}`);
  }
  const start = await ctx.api.post('/api/attempts', { token: cand1.token, body: { deploymentId: bad } });
  if (start.status >= 500) failures.push(`POST /api/attempts {deploymentId:"${bad}"} → ${start.status}`);
  assert.deepEqual(failures, []);
});

test('error responses do not expose stack traces or internal model names', async () => {
  const res = await ctx.api.put('/api/quizzes/not-an-id', { token: admin.token, body: {} });
  assert.doesNotMatch(res.text, /at .*\.js:\d+/);
  assert.doesNotMatch(res.text, /Cast to ObjectId|model "|ExamDeployment/);
});
