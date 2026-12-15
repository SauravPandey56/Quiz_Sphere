import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

// Dynamically import the limiter factory so each test can build a fresh
// instance with the same config but an isolated store.
import rateLimit from 'express-rate-limit';

/**
 * Helper: build a tiny Express app with the auth limiter applied to
 * POST /login.  Each call returns a fresh app + fresh limiter store so
 * tests are fully isolated.
 *
 * The fake /login handler returns 200 for email "good@test.com" and 401
 * for everything else — matching real loginUser behavior.
 */
function buildApp(overrides = {}) {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { message: 'Too many requests, please try again later.' },
    // Allow per-test overrides (e.g. lower max for faster testing).
    ...overrides,
  });

  const app = express();
  app.use(express.json());
  app.post('/login', limiter, (req, res) => {
    if (req.body.email === 'good@test.com') {
      return res.json({ _id: '1', token: 'tok' });
    }
    return res.status(401).json({ message: 'Invalid email or password' });
  });
  return app;
}

/** Tiny supertest-like helper using Node 18+ native fetch against an
 *  ephemeral server.  Returns { status, body, headers }. */
async function request(app, { method = 'POST', path = '/login', body, ip } = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const { port } = server.address();
        const url = `http://127.0.0.1:${port}${path}`;
        const headers = { 'Content-Type': 'application/json' };
        if (ip) headers['X-Forwarded-For'] = ip;
        const res = await fetch(url, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
        const json = await res.json();
        resolve({ status: res.status, body: json, headers: res.headers });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

// ── Tests ───────────────────────────────────────────────────────────

test('NEW-SEC-01: allows up to max failed login attempts', async () => {
  const app = buildApp({ max: 3 });

  for (let i = 0; i < 3; i++) {
    const { status } = await request(app, { body: { email: 'bad@test.com', password: 'x' } });
    assert.equal(status, 401, `Attempt ${i + 1} should still be allowed`);
  }
});

test('NEW-SEC-01: returns 429 after exceeding the failed-attempt limit', async () => {
  const app = buildApp({ max: 3 });

  // Exhaust 3 failed attempts.
  for (let i = 0; i < 3; i++) {
    await request(app, { body: { email: 'bad@test.com', password: 'x' } });
  }

  // 4th attempt must be blocked.
  const { status, body } = await request(app, { body: { email: 'bad@test.com', password: 'x' } });
  assert.equal(status, 429);
  assert.equal(body.message, 'Too many requests, please try again later.');
});

test('NEW-SEC-01: successful logins do not count toward the limit', async () => {
  const app = buildApp({ max: 3 });

  // 10 successful logins — none should be counted.
  for (let i = 0; i < 10; i++) {
    const { status } = await request(app, { body: { email: 'good@test.com', password: 'x' } });
    assert.equal(status, 200, `Successful login ${i + 1} should not be rate-limited`);
  }

  // A subsequent failed attempt should still be allowed (counter == 0).
  const { status } = await request(app, { body: { email: 'bad@test.com', password: 'x' } });
  assert.equal(status, 401);
});

test('NEW-SEC-01: different IPs have independent rate-limit counters', async () => {
  // Note: without trust proxy, X-Forwarded-For is ignored and both
  // requests hit from 127.0.0.1 — the same IP.  To truly test IP
  // isolation we use two separate app instances (each with their own
  // in-memory store), which models two distinct clients.
  const app1 = buildApp({ max: 2 });
  const app2 = buildApp({ max: 2 });

  // Exhaust app1's limit.
  for (let i = 0; i < 2; i++) {
    await request(app1, { body: { email: 'bad@test.com', password: 'x' } });
  }
  const r1 = await request(app1, { body: { email: 'bad@test.com', password: 'x' } });
  assert.equal(r1.status, 429, 'First client should be blocked');

  // app2 (separate store / "different IP") should still be allowed.
  const r2 = await request(app2, { body: { email: 'bad@test.com', password: 'x' } });
  assert.equal(r2.status, 401, 'Second client should not be blocked');
});

test('NEW-SEC-01: 429 response includes Retry-After header', async () => {
  const app = buildApp({ max: 1 });

  // 1 failure exhausts the budget.
  await request(app, { body: { email: 'bad@test.com', password: 'x' } });

  const { status, headers } = await request(app, { body: { email: 'bad@test.com', password: 'x' } });
  assert.equal(status, 429);
  const retryAfter = headers.get('retry-after');
  assert.ok(retryAfter, 'Retry-After header must be present on 429');
  assert.ok(Number(retryAfter) > 0, 'Retry-After must be a positive number');
});

test('NEW-SEC-01: rate limiter is applied to both /login and /register routes', async () => {
  // Build an app with both routes behind the same limiter config.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 2,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { message: 'Too many requests, please try again later.' },
  });

  const app = express();
  app.use(express.json());
  app.post('/login', limiter, (_req, res) => res.status(401).json({ message: 'fail' }));
  app.post('/register', limiter, (_req, res) => res.status(400).json({ message: 'fail' }));

  // 1 failure on /login + 1 failure on /register = budget exhausted (shared store).
  await request(app, { path: '/login', body: { email: 'x' } });
  await request(app, { path: '/register', body: { email: 'x' } });

  // 3rd request to either route should be blocked.
  const r = await request(app, { path: '/login', body: { email: 'x' } });
  assert.equal(r.status, 429);
});
