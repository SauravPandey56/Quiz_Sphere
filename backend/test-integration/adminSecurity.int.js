// Secure admin panel — HTTP acceptance tests 1–12 from ADMIN_SECURITY_AUDIT.md §7.
// Runs on a throwaway local database (see helpers.js); never uses backend/.env.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

// Read by createApp(): one trusted proxy hop so tests can simulate many client
// IPs with X-Forwarded-For.
process.env.TRUST_PROXY = '1';
delete process.env.ADMIN_PORTAL_PATH;

const { startIntegration, models, PASSWORD, resetAuthRateLimit, FAKE_ID } = await import('./helpers.js');
const { createApp } = await import('../src/app.js');
const { syncPrimaryAdmin, seedInitialData } = await import('../src/shared/utils/seedAdmin.js');
const { validateSecurityConfig, ADMIN_COOKIE_NAME } = await import('../src/config/security.js');

let ctx;
let admin; let examiner; let candidate; let course;
let ipSeq = 0;
const nextIp = () => `203.0.113.${(ipSeq += 1) % 250}`;

before(async () => {
  ctx = await startIntegration('admin_security');
  course = await ctx.createCourse('Admin Security Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
  candidate = await ctx.createUser('candidate', { course: course._id });
});
after(async () => {
  delete process.env.TRUST_PROXY;
  await ctx?.stop();
});
beforeEach(async () => {
  await models.LoginThrottle.deleteMany({});
  await resetAuthRateLimit();
});

const adminLogin = (email, password, ip = nextIp(), headers = {}) =>
  ctx.api.post('/api/admin/auth/login', { body: { email, password }, headers: { 'X-Forwarded-For': ip, ...headers } });

const cookieFrom = (res) => {
  const raw = res.headers.getSetCookie?.() ?? [];
  const line = raw.find((c) => c.startsWith(`${ADMIN_COOKIE_NAME}=`));
  return line ? { line, value: line.split(';')[0].slice(ADMIN_COOKIE_NAME.length + 1) } : null;
};

// Sends a raw admin cookie (and optional CSRF header) without the harness'
// automatic session handling.
const withCookie = (value, csrf) => ({
  Cookie: `${ADMIN_COOKIE_NAME}=${value}`,
  ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
});

const signedInAdmin = async () => {
  const res = await adminLogin(admin.user.email, PASSWORD);
  assert.equal(res.status, 200, res.text);
  return { cookie: cookieFrom(res).value, csrf: res.body.csrfToken, res };
};

// ---------------------------------------------------------------- 1
test('AT-1: public registration cannot create an admin', async () => {
  const res = await ctx.api.post('/api/auth/register', {
    body: { name: 'X', email: 'reg-admin@phase-e.test', password: PASSWORD, role: 'admin' },
  });
  assert.equal(res.status, 403);
  assert.equal(await models.User.countDocuments({ email: 'reg-admin@phase-e.test' }), 0);
});

// ---------------------------------------------------------------- 2
test('AT-2: admin login refuses candidate/examiner credentials with the wrong-password response; normal login refuses the admin', async () => {
  const wrong = await adminLogin(admin.user.email, 'Wrong-Pass1!');
  const unknown = await adminLogin('nobody@phase-e.test', PASSWORD);
  const cand = await adminLogin(candidate.user.email, PASSWORD);
  const exam = await adminLogin(examiner.user.email, PASSWORD);
  for (const res of [wrong, unknown, cand, exam]) {
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, wrong.body);
    assert.equal(cookieFrom(res), null, 'no session cookie on failure');
  }

  const normalAdmin = await ctx.api.post('/api/auth/login', { body: { email: admin.user.email, password: PASSWORD } });
  const normalWrong = await ctx.api.post('/api/auth/login', { body: { email: candidate.user.email, password: 'Wrong-Pass1!' } });
  assert.equal(normalAdmin.status, 401);
  assert.deepEqual(normalAdmin.body, normalWrong.body);
  assert.equal(normalAdmin.body.token, undefined);

  // Candidates and examiners still sign in normally.
  assert.equal((await ctx.api.post('/api/auth/login', { body: { email: candidate.user.email, password: PASSWORD } })).status, 200);
  assert.equal((await ctx.api.post('/api/auth/login', { body: { email: examiner.user.email, password: PASSWORD } })).status, 200);
});

// ---------------------------------------------------------------- 3
test('AT-3: admin login issues a short-lived HttpOnly/Secure/SameSite=Strict admin cookie, audits it, and leaks no secrets', async () => {
  const { res, cookie } = await signedInAdmin();
  const { line } = cookieFrom(res);
  assert.match(line, /HttpOnly/i);
  assert.match(line, /Secure/i);
  assert.match(line, /SameSite=Strict/i);
  assert.match(line, /Path=\/api/i);
  const maxAge = Number(/Max-Age=(\d+)/i.exec(line)?.[1]);
  assert.ok(maxAge > 0 && maxAge <= 30 * 60, `Max-Age ${maxAge}`);

  assert.deepEqual(Object.keys(res.body).sort(), ['csrfToken', 'expiresAt', 'portalPath', 'user']);
  assert.equal(res.body.user.role, 'admin');
  const text = JSON.stringify(res.body);
  assert.ok(!/password|\$2[aby]\$/i.test(text), 'no password or hash in the response');
  assert.ok(!text.includes(cookie), 'the session token is not in the body');
  assert.equal(res.headers.get('cache-control'), 'no-store');

  const payload = jwt.decode(cookie);
  assert.equal(payload.typ, 'admin');
  assert.equal(payload.aud, 'quizsphere-admin');
  assert.ok(payload.exp - payload.iat <= 30 * 60);
  assert.equal(await models.AdminSession.countDocuments({ jti: payload.jti, revokedAt: null }), 1);
  assert.ok(await models.AuditLog.exists({ action: 'admin.login.succeeded', targetId: admin.user._id }));

  const me = await ctx.api.get('/api/admin/auth/me', { headers: withCookie(cookie) });
  assert.equal(me.status, 200);
  assert.equal(me.body.csrfToken, res.body.csrfToken, '/me returns the same session CSRF token');
});

// ---------------------------------------------------------------- 4
test('AT-4: MongoDB-backed admin login limits per email and per IP; successes are not counted', async () => {
  // Per email, from rotating IPs.
  for (let i = 0; i < 5; i += 1) assert.equal((await adminLogin(admin.user.email, 'Wrong-Pass1!')).status, 401);
  const blockedEmail = await adminLogin(admin.user.email, 'Wrong-Pass1!');
  assert.equal(blockedEmail.status, 429);
  assert.ok(Number(blockedEmail.headers.get('retry-after')) > 0);
  assert.equal((await adminLogin(admin.user.email, PASSWORD)).status, 429, 'correct password is blocked too');
  assert.ok(await models.LoginThrottle.exists({ key: `admin-email:${admin.user.email}` }), 'shared counter is in MongoDB');

  // Per IP, across emails.
  await models.LoginThrottle.deleteMany({});
  const ip = '198.51.100.7';
  for (let i = 0; i < 10; i += 1) assert.equal((await adminLogin(`probe${i}@phase-e.test`, 'Wrong-Pass1!', ip)).status, 401);
  assert.equal((await adminLogin('probe-final@phase-e.test', 'Wrong-Pass1!', ip)).status, 429);
  assert.equal((await adminLogin(admin.user.email, PASSWORD, ip)).status, 429);
  assert.equal((await adminLogin(admin.user.email, PASSWORD)).status, 200, 'other IPs are unaffected');

  // A success resets the per-email count and is not counted itself.
  await models.LoginThrottle.deleteMany({});
  for (let i = 0; i < 4; i += 1) await adminLogin(admin.user.email, 'Wrong-Pass1!');
  assert.equal((await adminLogin(admin.user.email, PASSWORD)).status, 200);
  for (let i = 0; i < 5; i += 1) assert.equal((await adminLogin(admin.user.email, 'Wrong-Pass1!')).status, 401);
  assert.equal((await adminLogin(admin.user.email, 'Wrong-Pass1!')).status, 429);
});

// ---------------------------------------------------------------- 5
// Every admin-only route (ADMIN_SECURITY_AUDIT.md §1.5).
const ADMIN_ONLY_ROUTES = [
  ['get', '/api/users'], ['get', '/api/users/performance'], ['post', '/api/users/create'],
  ['delete', `/api/users/${FAKE_ID}`], ['put', `/api/users/${FAKE_ID}/toggle-block`],
  ['put', `/api/users/${FAKE_ID}/academic-details`], ['get', `/api/users/${FAKE_ID}/academic-details/history`],
  ['delete', `/api/quizzes/${FAKE_ID}`], ['put', `/api/quizzes/${FAKE_ID}/approve`],
  ['put', `/api/quizzes/${FAKE_ID}/postpone`], ['put', `/api/quizzes/${FAKE_ID}/pause`],
  ['put', `/api/quizzes/${FAKE_ID}/extend`], ['put', `/api/quizzes/${FAKE_ID}/broadcast`],
  ['put', `/api/quizzes/${FAKE_ID}/force-submit`], ['post', `/api/quizzes/${FAKE_ID}/handle-permission`],
  ['get', '/api/feedback'], ['get', '/api/feedback/unread-count'], ['put', `/api/feedback/${FAKE_ID}/read`],
  ['delete', `/api/feedback/${FAKE_ID}`], ['post', '/api/settings'], ['delete', `/api/settings/${FAKE_ID}`],
  ['delete', `/api/courses/${FAKE_ID}`], ['get', '/api/admin/auth/me'], ['post', '/api/admin/auth/logout'],
];

test('AT-5: every admin-only route rejects missing, expired, tampered and alg:none tokens, candidates and examiners', async () => {
  const { cookie, csrf } = await signedInAdmin();
  const payload = jwt.decode(cookie);
  const secret = process.env.JWT_SECRET;
  const expired = jwt.sign({ typ: 'admin', iat: payload.iat - 7200, exp: payload.iat - 3600 }, secret, {
    subject: payload.sub, jwtid: payload.jti, audience: 'quizsphere-admin', issuer: 'quizsphere',
  });
  const [h, p, s] = cookie.split('.');
  const tampered = `${h}.${Buffer.from(JSON.stringify({ ...payload, sub: candidate.id })).toString('base64url')}.${s}`;
  const algNone = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${p}.`;
  const wrongAudience = jwt.sign({ typ: 'admin' }, secret, {
    subject: payload.sub, jwtid: payload.jti, audience: 'someone-else', issuer: 'quizsphere', expiresIn: 600,
  });

  const failures = [];
  for (const [method, path] of ADMIN_ONLY_ROUTES) {
    const label = `${method.toUpperCase()} ${path}`;
    const checks = [
      ['no token', {}, 401],
      ['expired cookie', { headers: withCookie(expired, csrf) }, 401],
      ['tampered cookie', { headers: withCookie(tampered, csrf) }, 401],
      ['alg:none cookie', { headers: withCookie(algNone, csrf) }, 401],
      ['wrong audience', { headers: withCookie(wrongAudience, csrf) }, 401],
      ['admin token as Bearer', { headers: { Authorization: `Bearer ${cookie}` } }, 401],
      ['candidate', { token: candidate.token }, path.startsWith('/api/admin/') ? 401 : 403],
      ['examiner', { token: examiner.token }, path.startsWith('/api/admin/') ? 401 : 403],
    ];
    for (const [name, options, expected] of checks) {
      const res = await ctx.api[method](path, { body: {}, ...options });
      if (res.status !== expected) failures.push(`${label} [${name}] → ${res.status}, expected ${expected}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('AT-5: the admin passes authorization on every admin-only route; key routes return 2xx', async () => {
  const { cookie, csrf } = await signedInAdmin();
  const headers = withCookie(cookie, csrf);
  const blocked = [];
  for (const [method, path] of ADMIN_ONLY_ROUTES.filter(([, p]) => p !== '/api/admin/auth/logout')) {
    const res = await ctx.api[method](path, { body: {}, headers });
    if (res.status === 401 || res.status === 403 || res.status >= 500) blocked.push(`${method.toUpperCase()} ${path} → ${res.status}`);
  }
  assert.deepEqual(blocked, []);
  for (const path of ['/api/users', '/api/users/performance', '/api/feedback', '/api/feedback/unread-count', '/api/admin/auth/me']) {
    assert.equal((await ctx.api.get(path, { headers })).status, 200, path);
  }
  const setting = await ctx.api.post('/api/settings', { headers, body: { type: 'campus', value: 'AT5 Campus' } });
  assert.equal(setting.status, 201);
});

test('AT-5: state-changing admin requests need the session CSRF token', async () => {
  const { cookie, csrf } = await signedInAdmin();
  const body = { type: 'campus', value: 'CSRF Campus' };
  const missing = await ctx.api.post('/api/settings', { body, headers: withCookie(cookie) });
  assert.equal(missing.status, 403);
  assert.equal(missing.body.code, 'CSRF_INVALID');
  const other = await signedInAdmin();
  const wrong = await ctx.api.post('/api/settings', { body, headers: withCookie(cookie, other.csrf) });
  assert.equal(wrong.status, 403, 'another session\'s CSRF token is rejected');
  assert.equal(await models.SystemSetting.countDocuments({ value: 'CSRF Campus' }), 0);
  assert.equal((await ctx.api.get('/api/users', { headers: withCookie(cookie) })).status, 200, 'safe methods need no CSRF header');
  assert.equal((await ctx.api.post('/api/settings', { body, headers: withCookie(cookie, csrf) })).status, 201);
});

// ---------------------------------------------------------------- 6
test('AT-6: candidate tokens never reach admin APIs; legacy admin Bearer tokens get the migration code', async () => {
  for (const path of ['/api/admin/auth/me', '/api/users', '/api/feedback']) {
    const res = await ctx.api.get(path, { token: candidate.token });
    assert.ok([401, 403].includes(res.status), `${path} → ${res.status}`);
  }
  const legacy = jwt.sign({ id: admin.user._id }, process.env.JWT_SECRET, { expiresIn: '30d' });
  for (const path of ['/api/users', '/api/auth/me', '/api/quizzes']) {
    const res = await ctx.api.get(path, { headers: { Authorization: `Bearer ${legacy}` } });
    assert.equal(res.status, 401, path);
    assert.equal(res.body.code, 'ADMIN_SESSION_MIGRATED', path);
  }
});

// ---------------------------------------------------------------- 7
test('AT-7: admins cannot delete or block admin accounts, including their own', async () => {
  const other = await models.User.create({ name: 'Other Admin', email: 'other.admin@phase-e.test', password: 'x', role: 'admin' });
  const cases = [
    ['delete', `/api/users/${other._id}`, 403],
    ['put', `/api/users/${other._id}/toggle-block`, 403],
    ['delete', `/api/users/${admin.id}`, 409],
    ['put', `/api/users/${admin.id}/toggle-block`, 409],
  ];
  for (const [method, path, expected] of cases) {
    assert.equal((await ctx.api[method](path, { token: admin.token })).status, expected, `${method} ${path}`);
  }
  const reloaded = await models.User.findById(other._id);
  assert.equal(reloaded.isActive, true);
  assert.equal((await models.User.findById(admin.id)).isActive, true);

  const target = await ctx.createUser('examiner');
  assert.equal((await ctx.api.put(`/api/users/${target.id}/toggle-block`, { token: admin.token })).status, 200);
  assert.ok(await models.AuditLog.exists({ action: 'user.block_toggled', targetId: target.user._id, actor: admin.user._id }));
  assert.equal((await ctx.api.delete(`/api/users/${target.id}`, { token: admin.token })).status, 200);
  assert.ok(await models.AuditLog.exists({ action: 'user.deleted', targetId: target.user._id }));
  await models.User.deleteOne({ _id: other._id });
});

// ---------------------------------------------------------------- 8
test('AT-8: user management cannot create admins or take operator emails', async () => {
  const base = { name: 'Made', password: 'Managed-Pass1!' };
  const asAdmin = await ctx.api.post('/api/users/create', { token: admin.token, body: { ...base, email: 'made.admin@phase-e.test', role: 'admin' } });
  assert.equal(asAdmin.status, 403);
  const invalid = await ctx.api.post('/api/users/create', { token: admin.token, body: { ...base, email: 'made.super@phase-e.test', role: 'superadmin' } });
  assert.equal(invalid.status, 400);
  const injected = await ctx.api.post('/api/users/create', { token: admin.token, body: { ...base, email: { $ne: null }, role: 'examiner' } });
  assert.equal(injected.status, 400);
  assert.equal(await models.User.countDocuments({ email: /^made\./ }), 0);

  const ok = await ctx.api.post('/api/users/create', { token: admin.token, body: { ...base, email: 'made.examiner@phase-e.test', role: 'examiner' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.role, 'examiner');
  assert.ok(await models.AuditLog.exists({ action: 'user.created', targetId: ok.body._id }));
});

// ---------------------------------------------------------------- 9
test('AT-9: the seeder leaves unchanged credentials alone and rotates on change', async (t) => {
  const email = 'primary.admin@phase-e.test';
  const first = 'Primary-Pass1!';
  // Run against an empty admin set (as on a first deployment), then put the
  // harness admin back unchanged.
  const stashed = await models.User.find({ role: 'admin' }).lean();
  await models.User.deleteMany({ role: 'admin' });
  t.after(async () => {
    await models.User.deleteMany({ role: 'admin' });
    await models.User.insertMany(stashed);
  });
  assert.equal(await syncPrimaryAdmin({ email, password: first }), 'created');
  const created = await models.User.findOne({ email });

  // Two restarts with the same environment: nothing written.
  assert.equal(await syncPrimaryAdmin({ email, password: first }), 'unchanged');
  assert.equal(await syncPrimaryAdmin({ email, password: first }), 'unchanged');
  const afterRestarts = await models.User.findOne({ email });
  assert.equal(afterRestarts.password, created.password);
  assert.equal(String(afterRestarts.passwordChangedAt), String(created.passwordChangedAt));

  const login = await adminLogin(email, first);
  assert.equal(login.status, 200);
  const cookie = cookieFrom(login).value;
  assert.equal((await ctx.api.get('/api/admin/auth/me', { headers: withCookie(cookie) })).status, 200, 'session survives restarts');

  // New password in the environment: hash replaced, sessions revoked.
  assert.equal(await syncPrimaryAdmin({ email, password: 'Rotated-Pass2!' }), 'updated');
  assert.equal((await ctx.api.get('/api/admin/auth/me', { headers: withCookie(cookie) })).status, 401);
  assert.equal((await adminLogin(email, first)).status, 401);
  assert.equal((await adminLogin(email, 'Rotated-Pass2!')).status, 200);
  const audit = await models.AuditLog.findOne({ action: 'admin.credentials.synced', targetId: created._id }).lean();
  assert.deepEqual(audit.changes.map((c) => c.field), ['password']);
  assert.ok(!JSON.stringify(audit).includes('Rotated-Pass2!'), 'no credential values in the audit log');

  // ADMIN_EMAIL changed: the same account is renamed (no second admin).
  assert.equal(await syncPrimaryAdmin({ email: 'renamed.admin@phase-e.test', password: 'Rotated-Pass2!' }), 'updated');
  assert.equal(await models.User.countDocuments({ role: 'admin' }), 1);
  assert.equal((await models.User.findById(created._id)).email, 'renamed.admin@phase-e.test');
});

// ---------------------------------------------------------------- 10
test('AT-10: the seeder refuses a non-admin ADMIN_EMAIL and weak production credentials', async () => {
  const saved = { ...process.env };
  try {
    process.env.ADMIN_EMAIL = candidate.user.email;
    process.env.ADMIN_PASSWORD = 'Seed-Pass1!';
    await assert.rejects(seedInitialData(), /non-admin user/);
    assert.equal((await models.User.findById(candidate.id)).role, 'candidate');

    process.env.ADMIN_EMAIL = 'weak.admin@phase-e.test';
    process.env.ADMIN_PASSWORD = 'weak';
    process.env.NODE_ENV = 'production';
    await assert.rejects(seedInitialData(), /password policy/);
    assert.equal(await models.User.countDocuments({ email: 'weak.admin@phase-e.test' }), 0);

    const { errors } = validateSecurityConfig({ production: true });
    assert.ok(errors.some((e) => e.includes('ADMIN_PASSWORD')));
    assert.ok(errors.some((e) => e.includes('CORS_ORIGINS')));
    assert.ok(errors.some((e) => e.includes('JWT_SECRET')), 'short JWT_SECRET is an error in production');
    assert.ok(errors.every((e) => !e.includes('weak') && !e.includes(process.env.JWT_SECRET)), 'messages never echo values');
  } finally {
    for (const key of ['ADMIN_EMAIL', 'ADMIN_PASSWORD', 'NODE_ENV']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

// ---------------------------------------------------------------- 11
test('AT-11: logout revokes the session server-side and clears the cookie', async () => {
  const { cookie, csrf } = await signedInAdmin();
  const noCsrf = await ctx.api.post('/api/admin/auth/logout', { headers: withCookie(cookie) });
  assert.equal(noCsrf.status, 403, 'logout also needs the CSRF token');
  const out = await ctx.api.post('/api/admin/auth/logout', { headers: withCookie(cookie, csrf) });
  assert.equal(out.status, 200);
  assert.match(cookieFrom(out).line, /Expires=Thu, 01 Jan 1970/i);
  // The old cookie value no longer works anywhere, even if a client kept it.
  assert.equal((await ctx.api.get('/api/admin/auth/me', { headers: withCookie(cookie) })).status, 401);
  assert.equal((await ctx.api.get('/api/users', { headers: withCookie(cookie) })).status, 401);
  assert.ok(await models.AuditLog.exists({ action: 'admin.logout', targetId: admin.user._id }));
});

// ---------------------------------------------------------------- 12
test('AT-12: security headers and credentialed CORS only for allowed origins', async () => {
  const res = await ctx.api.get('/api/health');
  assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.ok(res.headers.get('strict-transport-security'));
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-powered-by'), null);

  // Dev default (no CORS_ORIGINS): loopback origins may send cookies, others not.
  const loop = await ctx.api.get('/api/health', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(loop.headers.get('access-control-allow-credentials'), 'true');
  const foreign = await ctx.api.get('/api/health', { headers: { Origin: 'http://elsewhere.test' } });
  assert.equal(foreign.headers.get('access-control-allow-credentials'), null);

  // Configured allow-list.
  process.env.CORS_ORIGINS = 'https://app.quizsphere.test';
  const app = createApp();
  delete process.env.CORS_ORIGINS;
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const allowed = await fetch(`${base}/api/health`, { headers: { Origin: 'https://app.quizsphere.test' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.quizsphere.test');
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
    const evil = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.test' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
    assert.equal(evil.headers.get('access-control-allow-credentials'), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// ---------------------------------------------------------- portal path
test('admin portal path comes from ADMIN_PORTAL_PATH and is only a routing hint', async () => {
  const check = async (path) => (await ctx.api.post('/api/admin/auth/portal-check', { body: { path } })).body.isAdminPortal;
  assert.equal(await check('/secure-admin-portal'), true);
  assert.equal(await check('/Secure-Admin-Portal/'), true);
  assert.equal(await check('/secure-admin-portal/login'), true);
  for (const path of ['/', '/login', '/admin', '/secure-admin-portal-x', '/secure-admin-portal/users', null, 42, { $ne: 1 }]) {
    assert.equal(await check(path), false, String(path));
  }
  process.env.ADMIN_PORTAL_PATH = 'ops-console-7';
  try {
    assert.equal(await check('/ops-console-7'), true);
    assert.equal(await check('/secure-admin-portal'), false);
    const { res } = await signedInAdmin();
    assert.equal(res.body.portalPath, '/ops-console-7');
  } finally {
    delete process.env.ADMIN_PORTAL_PATH;
  }
  // Knowing the path grants nothing.
  assert.equal((await ctx.api.get('/api/users', { headers: { Referer: 'http://localhost/secure-admin-portal' } })).status, 401);
});

test('login throttle counts concurrent failures exactly (shared across instances)', async () => {
  const { registerFailure, findActiveBlock } = await import('../src/modules/admin/loginThrottle.service.js');
  const key = 'admin-email:race@phase-e.test';
  await Promise.all(Array.from({ length: 12 }, () => registerFailure(key, 60_000)));
  assert.equal((await models.LoginThrottle.findOne({ key })).count, 12);
  assert.ok(await findActiveBlock([{ key, max: 12 }]));
  assert.equal(await findActiveBlock([{ key, max: 13 }]), null);
  // An expired window restarts at 1.
  await models.LoginThrottle.updateOne({ key }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await registerFailure(key, 60_000);
  assert.equal((await models.LoginThrottle.findOne({ key })).count, 1);
});
