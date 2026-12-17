// Phase F (B-0) — login throttling must not lock out users who share one IP
// (a campus/NAT network), while still stopping password guessing.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models, PASSWORD, resetAuthRateLimit } from './helpers.js';

const { authenticateUser } = await import('../src/modules/auth/auth.service.js');

let ctx;
before(async () => { ctx = await startIntegration('login_lockout'); });
after(async () => { await ctx?.stop(); });
beforeEach(resetAuthRateLimit);

const login = (email, password) => ctx.api.post('/api/auth/login', { body: { email, password } });
const WRONG = 'Wrong-Pass1!';

const withEnv = async (vars, fn) => {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
};

test('B-0 regression: 60 concurrent successful logins from one IP all succeed', async () => {
  const users = await Promise.all(Array.from({ length: 60 }, () => ctx.createUser('candidate')));
  const results = await Promise.all(users.map(({ user }) => login(user.email, PASSWORD)));
  const statuses = results.map((r) => r.status);
  assert.deepEqual([...new Set(statuses)], [200], `got ${JSON.stringify(statuses.filter((s) => s !== 200))}`);
  assert.equal(await models.LoginThrottle.countDocuments({ key: /^login-/ }), 0, 'successful logins create no counters');
});

test('B-0 regression: one student locked out does not block the rest of the room', async () => {
  const [locked, other] = await Promise.all([ctx.createUser('candidate'), ctx.createUser('candidate')]);
  for (let i = 0; i < 5; i += 1) assert.equal((await login(locked.user.email, WRONG)).status, 401);
  assert.equal((await login(locked.user.email, WRONG)).status, 429);
  assert.equal((await login(other.user.email, PASSWORD)).status, 200, 'same IP, different account still signs in');
});

test('a locked account gets 429 with Retry-After, even with the correct password', async () => {
  const { user } = await ctx.createUser('examiner');
  for (let i = 0; i < 5; i += 1) await login(user.email, WRONG);
  const blocked = await login(user.email, PASSWORD);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.message, 'Too many requests, please try again later.');
  const retryAfter = Number(blocked.headers.get('retry-after'));
  assert.ok(retryAfter > 0 && retryAfter <= 15 * 60, `Retry-After ${retryAfter}`);
});

test('the account counter is case-insensitive and cleared by a successful login', async () => {
  const { user } = await ctx.createUser('candidate');
  for (let i = 0; i < 4; i += 1) await login(user.email.toUpperCase(), WRONG);
  assert.equal((await login(user.email, PASSWORD)).status, 200);
  // Counter reset: 5 more failures are allowed before the block.
  for (let i = 0; i < 5; i += 1) assert.equal((await login(user.email, WRONG)).status, 401);
  assert.equal((await login(user.email, WRONG)).status, 429);
});

test('unknown emails and admin credentials count as failures (same 401, no enumeration)', async () => {
  for (let i = 0; i < 5; i += 1) assert.equal((await login('nobody@phase-e.test', WRONG)).status, 401);
  assert.equal((await login('nobody@phase-e.test', WRONG)).status, 429);
  const admin = await ctx.createUser('admin');
  const res = await login(admin.user.email, PASSWORD);
  assert.equal(res.status, 401);
  assert.equal(res.body.message, 'Invalid email or password');
  assert.ok(await models.LoginThrottle.exists({ key: `login-acct:${admin.user.email}` }));
});

test('per-IP failure ceiling stops guessing across many accounts (configurable)', async () => {
  await withEnv({ LOGIN_MAX_FAILURES_PER_IP: '3' }, async () => {
    for (let i = 0; i < 3; i += 1) assert.equal((await login(`guess${i}@phase-e.test`, WRONG)).status, 401);
    const { user } = await ctx.createUser('candidate');
    assert.equal((await login(user.email, PASSWORD)).status, 429, 'IP is blocked after the ceiling');
  });
});

test('per-account ceiling across IPs stops distributed guessing; other IPs are not blocked by one IP', async () => {
  const { user } = await ctx.createUser('candidate');
  await withEnv({ LOGIN_MAX_FAILURES_PER_ACCOUNT: '8' }, async () => {
    // Attacker IP A uses up its account+IP budget.
    for (let i = 0; i < 5; i += 1) await assert.rejects(authenticateUser(user.email, WRONG, { ip: '203.0.113.1' }), { statusCode: 401 });
    await assert.rejects(authenticateUser(user.email, PASSWORD, { ip: '203.0.113.1' }), { statusCode: 429 });
    // The real owner on another IP is not locked out by IP A.
    const ok = await authenticateUser(user.email, PASSWORD, { ip: '198.51.100.7' });
    assert.ok(ok.token);
    // Distributed guessing: 8 failures from 8 IPs reach the account-wide ceiling.
    for (let i = 0; i < 8; i += 1) await assert.rejects(authenticateUser(user.email, WRONG, { ip: `192.0.2.${i}` }), { statusCode: 401 });
    await assert.rejects(authenticateUser(user.email, PASSWORD, { ip: '198.51.100.99' }), { statusCode: 429 });
  });
});

test('counters live in MongoDB with a TTL expiry and only for failures', async () => {
  const { user } = await ctx.createUser('candidate');
  await login(user.email, WRONG);
  const rows = await models.LoginThrottle.find({ key: /^login-/ }).lean();
  assert.equal(rows.length, 3);
  assert.ok(rows.some((r) => r.key.startsWith(`login-acct-ip:${user.email}|`)), 'account + IP key');
  assert.ok(rows.some((r) => r.key === `login-acct:${user.email}`), 'account key');
  assert.ok(rows.some((r) => /^login-ip:.+/.test(r.key)), 'IP key');
  for (const r of rows) {
    assert.equal(r.count, 1);
    assert.ok(r.expiresAt > new Date() && r.expiresAt <= new Date(Date.now() + 15 * 60 * 1000 + 1000));
  }
});

test('register keeps its own IP limiter (5 failed registrations, then 429)', async () => {
  const statuses = [];
  for (let i = 0; i < 6; i += 1) {
    statuses.push((await ctx.api.post('/api/auth/register', { body: { name: 'x', email: `r${i}@phase-e.test`, password: 'weak' } })).status);
  }
  assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);
});

test('malformed login bodies are still rejected before any counting', async () => {
  assert.equal((await ctx.api.post('/api/auth/login', { body: { email: { $ne: null }, password: 'x' } })).status, 400);
  assert.equal((await ctx.api.post('/api/auth/login', { body: {} })).status, 400);
  assert.equal(await models.LoginThrottle.countDocuments({ key: /^login-/ }), 0);
});
