// Unit tests for backend/src/config/security.js (no database).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAdminPortalPath,
  matchesAdminPortalPath,
  isValidPortalPath,
  validateSecurityConfig,
  getAdminSessionTtlMinutes,
  getTrustProxyHops,
  DEFAULT_ADMIN_PORTAL_PATH,
} from '../src/config/security.js';

const withEnv = (vars, fn) => {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
};

test('portal path: default, normalisation and reserved paths', () => {
  withEnv({ ADMIN_PORTAL_PATH: undefined }, () => assert.equal(getAdminPortalPath(), DEFAULT_ADMIN_PORTAL_PATH));
  withEnv({ ADMIN_PORTAL_PATH: 'Ops-Console/' }, () => assert.equal(getAdminPortalPath(), '/ops-console'));
  for (const bad of ['/api', '/login', '/attempt/x', '/quizzes', '/a', '/../etc', '/has space', '/x?y=1']) {
    assert.equal(isValidPortalPath(bad), false, bad);
  }
  withEnv({ ADMIN_PORTAL_PATH: '/api/admin' }, () => assert.equal(getAdminPortalPath(), DEFAULT_ADMIN_PORTAL_PATH));
  withEnv({ ADMIN_PORTAL_PATH: undefined }, () => {
    assert.equal(matchesAdminPortalPath('/secure-admin-portal/'), true);
    assert.equal(matchesAdminPortalPath('/secure-admin-portal/login'), true);
    assert.equal(matchesAdminPortalPath('/'), false);
    assert.equal(matchesAdminPortalPath({}), false);
    assert.equal(matchesAdminPortalPath('/x'.repeat(200)), false);
  });
});

test('session TTL and proxy hops are bounded', () => {
  withEnv({ ADMIN_SESSION_TTL_MINUTES: undefined }, () => assert.equal(getAdminSessionTtlMinutes(), 30));
  withEnv({ ADMIN_SESSION_TTL_MINUTES: '1' }, () => assert.equal(getAdminSessionTtlMinutes(), 30));
  withEnv({ ADMIN_SESSION_TTL_MINUTES: '60' }, () => assert.equal(getAdminSessionTtlMinutes(), 60));
  withEnv({ TRUST_PROXY: 'true' }, () => assert.equal(getTrustProxyHops(), 0));
  withEnv({ TRUST_PROXY: '2' }, () => assert.equal(getTrustProxyHops(), 2));
});

test('validateSecurityConfig: production errors, development warnings, no secret values', () => {
  const env = {
    JWT_SECRET: 'short-secret',
    CORS_ORIGINS: undefined,
    ADMIN_EMAIL: 'a@example.com',
    ADMIN_PASSWORD: 'weakpass',
    ADMIN_PORTAL_PATH: '/api',
    COOKIE_SECURE: 'false',
    ADMIN_JWT_SECRET: undefined,
  };
  withEnv(env, () => {
    const prod = validateSecurityConfig({ production: true });
    assert.equal(prod.warnings.length, 0);
    for (const name of ['JWT_SECRET', 'CORS_ORIGINS', 'COOKIE_SECURE', 'ADMIN_PORTAL_PATH', 'ADMIN_PASSWORD']) {
      assert.ok(prod.errors.some((m) => m.includes(name)), name);
    }
    const all = prod.errors.join(' ');
    assert.ok(!all.includes('short-secret') && !all.includes('weakpass'));

    const dev = validateSecurityConfig({ production: false });
    assert.equal(dev.errors.length, 0);
    assert.ok(dev.warnings.length >= 3);
  });
  withEnv({ ...env, JWT_SECRET: 'x'.repeat(48), CORS_ORIGINS: 'https://app.test', ADMIN_PASSWORD: 'Strong-Pass1!', ADMIN_PORTAL_PATH: undefined, COOKIE_SECURE: undefined }, () => {
    assert.deepEqual(validateSecurityConfig({ production: true }), { errors: [], warnings: [] });
  });
  withEnv({ JWT_SECRET: undefined }, () => {
    assert.ok(validateSecurityConfig({ production: false }).errors.some((m) => m.includes('JWT_SECRET')));
  });
});
