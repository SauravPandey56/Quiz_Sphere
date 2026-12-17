// Phase F (B-0): candidate/examiner login throttle settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getLoginLimits } from '../src/config/security.js';

const KEYS = ['LOGIN_WINDOW_MINUTES', 'LOGIN_MAX_FAILURES_PER_ACCOUNT_IP', 'LOGIN_MAX_FAILURES_PER_ACCOUNT', 'LOGIN_MAX_FAILURES_PER_IP', 'LOGIN_MAX_REQUESTS_PER_IP'];
const withEnv = (vars, fn) => {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
};

test('login limits: defaults keep 5 failures per account+IP and a high shared-IP ceiling', () => {
  withEnv({}, () => {
    assert.deepEqual(getLoginLimits(), { windowMinutes: 15, maxPerAccountIp: 5, maxPerAccount: 50, maxPerIp: 200, maxRequestsPerIp: 5000 });
  });
});

test('login limits: valid env overrides apply; invalid values fall back to defaults', () => {
  withEnv({ LOGIN_WINDOW_MINUTES: '30', LOGIN_MAX_FAILURES_PER_ACCOUNT_IP: '3', LOGIN_MAX_FAILURES_PER_IP: '1000' }, () => {
    const l = getLoginLimits();
    assert.equal(l.windowMinutes, 30);
    assert.equal(l.maxPerAccountIp, 3);
    assert.equal(l.maxPerIp, 1000);
  });
  withEnv({ LOGIN_MAX_FAILURES_PER_ACCOUNT_IP: 'abc', LOGIN_MAX_REQUESTS_PER_IP: '-5', LOGIN_WINDOW_MINUTES: '0' }, () => {
    const l = getLoginLimits();
    assert.equal(l.maxPerAccountIp, 5);
    assert.equal(l.maxRequestsPerIp, 5000);
    assert.equal(l.windowMinutes, 15);
  });
});
