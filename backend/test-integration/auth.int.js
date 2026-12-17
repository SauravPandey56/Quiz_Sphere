// Phase E — HTTP integration: registration, login, JWT validation.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models, PASSWORD, signToken, FAKE_ID, resetAuthRateLimit } from './helpers.js';

let ctx;
before(async () => { ctx = await startIntegration('auth'); });
after(async () => { await ctx?.stop(); });
beforeEach(resetAuthRateLimit);

const register = (body) => ctx.api.post('/api/auth/register', { body });

test('register: candidate gets 201, a token and no password; password is stored hashed', async () => {
  const course = await ctx.createCourse();
  const res = await register({
    name: 'Reg Candidate', email: 'Reg.Candidate@Phase-E.test', password: PASSWORD,
    role: 'candidate', course: course._id.toString(), semester: 3,
  });
  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.role, 'candidate');
  assert.equal(res.body.password, undefined);
  const stored = await models.User.findOne({ email: 'reg.candidate@phase-e.test' });
  assert.ok(stored, 'email stored lower-cased');
  assert.notEqual(stored.password, PASSWORD);
  assert.match(stored.password, /^\$2[aby]\$/);
});

test('register: rejects admin role, bad email, weak password and duplicates', async () => {
  const course = await ctx.createCourse();
  const base = { name: 'X', password: PASSWORD, role: 'candidate', course: course._id.toString() };
  assert.equal((await register({ ...base, email: 'adm@phase-e.test', role: 'admin' })).status, 403);
  assert.equal((await register({ ...base, email: 'not-an-email' })).status, 400);
  assert.equal((await register({ ...base, email: 'weak@phase-e.test', password: 'weak' })).status, 400);
  assert.equal((await register({ ...base, email: 'dup@phase-e.test' })).status, 201);
  const dup = await register({ ...base, email: 'DUP@phase-e.test' });
  assert.equal(dup.status, 400, 'duplicate check is case-insensitive');
  assert.equal(await models.User.countDocuments({ email: 'adm@phase-e.test' }), 0);
});

test('register: mass assignment of isActive / passwordChangedAt / _id is ignored', async () => {
  const course = await ctx.createCourse();
  const res = await register({
    name: 'Mass', email: 'mass@phase-e.test', password: PASSWORD, role: 'candidate',
    course: course._id.toString(), isActive: false, passwordChangedAt: '2099-01-01', _id: FAKE_ID,
  });
  assert.equal(res.status, 201);
  const stored = await models.User.findOne({ email: 'mass@phase-e.test' });
  assert.equal(stored.isActive, true);
  assert.equal(stored.passwordChangedAt, undefined);
  assert.notEqual(stored._id.toString(), FAKE_ID);
});

test('register: unknown role is rejected as a client error, not a 500', async () => {
  const res = await register({ name: 'R', email: 'role@phase-e.test', password: PASSWORD, role: 'superadmin' });
  assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
  assert.equal(await models.User.countDocuments({ email: 'role@phase-e.test' }), 0);
});

test('login: correct credentials return a working token; response has no password', async () => {
  const { user } = await ctx.createUser('examiner');
  const res = await ctx.api.post('/api/auth/login', { body: { email: user.email.toUpperCase(), password: PASSWORD } });
  assert.equal(res.status, 200);
  assert.equal(res.body.password, undefined);
  const me = await ctx.api.get('/api/auth/me', { token: res.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.email, user.email);
  assert.equal(me.body.password, undefined);
});

test('login: wrong password and unknown email give the same 401 message', async () => {
  const { user } = await ctx.createUser('examiner');
  const wrong = await ctx.api.post('/api/auth/login', { body: { email: user.email, password: 'Wrong-Pass1!' } });
  const unknown = await ctx.api.post('/api/auth/login', { body: { email: 'nobody@phase-e.test', password: PASSWORD } });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.message, unknown.body.message);
});

test('login: deactivated account is refused with 403', async () => {
  const { user } = await ctx.createUser('examiner', { isActive: false });
  const res = await ctx.api.post('/api/auth/login', { body: { email: user.email, password: PASSWORD } });
  assert.equal(res.status, 403);
  assert.equal(res.body.token, undefined);
});

test('login: NoSQL operator injection in email/password never logs in and never 500s', async () => {
  await ctx.createUser('examiner');
  const attempts = [
    { email: { $ne: null }, password: PASSWORD },
    { email: { $regex: '.*' }, password: PASSWORD },
    { email: { $gt: '' }, password: { $ne: null } },
  ];
  for (const body of attempts) {
    const res = await ctx.api.post('/api/auth/login', { body });
    assert.equal(res.body?.token, undefined, `no token for ${JSON.stringify(body)}`);
    assert.ok(res.status === 400 || res.status === 401, `expected 400/401 for ${JSON.stringify(body)}, got ${res.status}`);
  }
});

test('JWT: missing, malformed, wrong-secret, alg=none, expired and unknown-user tokens are all 401', async () => {
  const { id } = await ctx.createUser('admin');
  const cases = {
    missing: undefined,
    garbage: 'not.a.jwt',
    wrongSecret: signToken({ id }, { secret: 'another-secret', expiresIn: '1h' }),
    expired: signToken({ id, exp: Math.floor(Date.now() / 1000) - 60 }),
    unknownUser: signToken({ id: FAKE_ID }, { expiresIn: '1h' }),
    algNone: `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ id })).toString('base64url')}.`,
  };
  for (const [name, token] of Object.entries(cases)) {
    const res = await ctx.api.get('/api/auth/me', { token });
    assert.equal(res.status, 401, `${name} → ${res.status}`);
  }
  const noScheme = await ctx.api.get('/api/auth/me', { headers: { Authorization: signToken({ id }) } });
  assert.equal(noScheme.status, 401, 'token without Bearer scheme');
});

test('JWT: tokens stop working when the user is blocked, deleted or changes password', async () => {
  const blocked = await ctx.createUser('examiner');
  await models.User.updateOne({ _id: blocked.id }, { isActive: false });
  assert.equal((await ctx.api.get('/api/auth/me', { token: blocked.token })).status, 401);

  const deleted = await ctx.createUser('examiner');
  await models.User.deleteOne({ _id: deleted.id });
  assert.equal((await ctx.api.get('/api/auth/me', { token: deleted.token })).status, 401);

  const changer = await ctx.createUser('candidate');
  const oldToken = signToken({ id: changer.id, iat: Math.floor(Date.now() / 1000) - 120 });
  const changed = await ctx.api.put('/api/users/profile', { token: changer.token, body: { password: 'Brand-New-Pass2!' } });
  assert.equal(changed.status, 200);
  assert.equal((await ctx.api.get('/api/auth/me', { token: oldToken })).status, 401);
});

test('profile update cannot change role, email, isActive or course (mass assignment)', async () => {
  const cand = await ctx.createUser('candidate');
  const otherCourse = await ctx.createCourse();
  const res = await ctx.api.put('/api/users/profile', {
    token: cand.token,
    body: { name: 'Renamed', role: 'admin', email: 'hijack@phase-e.test', isActive: false, course: otherCourse._id.toString() },
  });
  assert.equal(res.status, 200);
  const stored = await models.User.findById(cand.id);
  assert.equal(stored.name, 'Renamed');
  assert.equal(stored.role, 'candidate');
  assert.equal(stored.email, cand.user.email);
  assert.equal(stored.isActive, true);
  assert.equal(stored.course.toString(), cand.user.course.toString());
});

test('profile update with an out-of-range semester is a 400, not a 500', async () => {
  const cand = await ctx.createUser('candidate');
  const res = await ctx.api.put('/api/users/profile', { token: cand.token, body: { semester: 42 } });
  assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
});
