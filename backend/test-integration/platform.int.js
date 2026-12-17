// Phase E — HTTP integration: feedback, courses, settings, rate limiting,
// CORS, headers and request-size limits.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models, PASSWORD } from './helpers.js';

let ctx;
let admin; let examiner; let candidate;

before(async () => {
  ctx = await startIntegration('platform', { corsOrigins: 'http://allowed.test' });
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
  candidate = await ctx.createUser('candidate');
});
after(async () => { await ctx?.stop(); });

test('feedback: public submit persists; admin can list, count, mark read and delete', async () => {
  const sent = await ctx.api.post('/api/feedback', { body: { name: 'Guest', email: 'guest@phase-e.test', subject: 'Hi', message: 'Hello admin' } });
  assert.equal(sent.status, 201);
  const id = sent.body.feedback._id;
  assert.equal((await ctx.api.post('/api/feedback', { body: { name: 'NoMsg', email: 'x@phase-e.test' } })).status, 400);

  const count = await ctx.api.get('/api/feedback/unread-count', { token: admin.token });
  assert.equal(count.body.unreadCount, 1);
  const list = await ctx.api.get('/api/feedback', { token: admin.token });
  assert.equal(list.body.length, 1);
  assert.equal((await ctx.api.put(`/api/feedback/${id}/read`, { token: admin.token })).status, 200);
  assert.equal((await models.Feedback.findById(id)).isRead, true);
  assert.equal((await ctx.api.delete(`/api/feedback/${id}`, { token: admin.token })).status, 200);
  assert.equal(await models.Feedback.countDocuments(), 0);
});

test('feedback: non-string fields cannot smuggle operators into the stored document', async () => {
  const res = await ctx.api.post('/api/feedback', { body: { name: { $gt: '' }, email: 'a@phase-e.test', message: 'm' } });
  assert.ok(res.status >= 400 && res.status < 500, `got ${res.status}`);
});

test('courses: examiner can create; duplicate 400; admin deactivate hides it; re-create reactivates', async () => {
  const created = await ctx.api.post('/api/courses', { token: examiner.token, body: { name: 'Physics 101' } });
  assert.equal(created.status, 201);
  assert.equal((await ctx.api.post('/api/courses', { token: examiner.token, body: { name: 'Physics 101' } })).status, 400);
  assert.equal((await ctx.api.delete(`/api/courses/${created.body._id}`, { token: admin.token })).status, 200);
  const publicList = await ctx.api.get('/api/courses');
  assert.ok(!publicList.body.some((c) => c.name === 'Physics 101'));
  assert.equal((await ctx.api.post('/api/courses', { token: examiner.token, body: { name: 'Physics 101' } })).status, 200);
  assert.equal((await ctx.api.delete(`/api/courses/${created.body._id}`, { token: examiner.token })).status, 403);
});

test('courses: an operator object as the name is rejected and cannot reactivate an arbitrary course', async () => {
  const hidden = await models.Course.create({ name: 'Archived Course', isActive: false });
  const res = await ctx.api.post('/api/courses', { token: examiner.token, body: { name: { $ne: null } } });
  assert.ok(res.status >= 400 && res.status < 500, `got ${res.status}`);
  assert.equal((await models.Course.findById(hidden._id)).isActive, false);
});

test('settings: admin create/delete; invalid type is a 400', async () => {
  const created = await ctx.api.post('/api/settings', { token: admin.token, body: { type: 'campus', value: 'North' } });
  assert.equal(created.status, 201);
  assert.equal((await ctx.api.post('/api/settings', { token: admin.token, body: { type: 'campus', value: 'North' } })).status, 400);
  const bad = await ctx.api.post('/api/settings', { token: admin.token, body: { type: 'planet', value: 'Mars' } });
  assert.ok(bad.status >= 400 && bad.status < 500, `got ${bad.status}`);
  assert.equal((await ctx.api.delete(`/api/settings/${created.body._id}`, { token: admin.token })).status, 200);
});

test('rate limiting: 429 after 5 failed logins for one account; success is not counted', async () => {
  const { user } = await ctx.createUser('examiner');
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await ctx.api.post('/api/auth/login', { body: { email: user.email, password: PASSWORD } })).status, 200);
  }
  const statuses = [];
  for (let i = 0; i < 6; i += 1) {
    statuses.push((await ctx.api.post('/api/auth/login', { body: { email: user.email, password: 'Wrong-Pass1!' } })).status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
  const blocked = await ctx.api.post('/api/auth/login', { body: { email: user.email, password: PASSWORD } });
  assert.equal(blocked.status, 429, 'the correct password is also blocked during lockout');
  // Phase F (B-0): login failures are counted per account, so they no longer
  // use up the IP-keyed register limiter; register keeps its own limit.
  const reg = await ctx.api.post('/api/auth/register', { body: { name: 'x', email: 'rl@phase-e.test', password: 'weak' } });
  assert.equal(reg.status, 400, 'login failures do not block register');
});

test('CORS: allowed origin gets the header; a disallowed origin is refused without a 500', async () => {
  const ok = await ctx.api.get('/api/health', { headers: { Origin: 'http://allowed.test' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://allowed.test');
  const evil = await ctx.api.get('/api/health', { headers: { Origin: 'http://evil.test' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  assert.ok(evil.status < 500, `disallowed origin returned ${evil.status}`);
});

test('headers: no X-Powered-By fingerprint', async () => {
  const res = await ctx.api.get('/api/health');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('body limits: malformed JSON is 400 and oversized JSON is 413', async () => {
  const malformed = await ctx.api.post('/api/feedback', { rawBody: '{"name":' });
  assert.equal(malformed.status, 400);
  const big = await ctx.api.post('/api/feedback', { body: { name: 'n', email: 'e@phase-e.test', message: 'x'.repeat(200 * 1024) } });
  assert.equal(big.status, 413);
});

test('leaderboard is readable by any signed-in user and exposes no emails or answers', async () => {
  const res = await ctx.api.get('/api/attempts/leaderboard', { token: candidate.token });
  assert.equal(res.status, 200);
  assert.doesNotMatch(res.text, /@|correctAnswer|responses/);
});
