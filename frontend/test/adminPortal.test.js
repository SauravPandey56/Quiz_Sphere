// Secure admin panel — frontend logic for acceptance scenarios 13–18
// (ADMIN_SECURITY_AUDIT.md §7). No DOM; the browser checks are in the report.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_SESSION_INVALID,
  ADMIN_SESSION_MIGRATED,
  CSRF_INVALID,
  adminSessionEndCode,
  isLegacyAdminSession,
  isPortalLoginPath,
  shouldCheckAdminPortal,
  withAdminCsrf,
} from '../src/features/admin/utils/adminSession.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);

describe('AT-13/14: who may ask the server about the admin portal', () => {
  it('guests and admins check the path; signed-in candidates and examiners make no admin API call', () => {
    assert.equal(shouldCheckAdminPortal(null), true);
    assert.equal(shouldCheckAdminPortal({ role: 'admin' }), true);
    assert.equal(shouldCheckAdminPortal({ role: 'candidate' }), false);
    assert.equal(shouldCheckAdminPortal({ role: 'examiner' }), false);
  });

  it('the portal path is not compiled into the frontend source', () => {
    const hits = walk(SRC).filter((f) => /\.(jsx?|tsx?)$/.test(f) && read(path.relative(SRC, f)).includes('secure-admin-portal'));
    assert.deepEqual(hits, []);
  });

  it('candidates use the normal login only; the admin form posts to the admin endpoint', () => {
    assert.match(read('features/admin/services/adminAuthService.js'), /\/api\/admin\/auth\/login/);
    assert.doesNotMatch(read('services/authService.js'), /admin/);
  });
});

describe('AT-15: a forged localStorage role cannot open the admin UI', () => {
  it('a stored admin session is treated as legacy and discarded', () => {
    assert.equal(isLegacyAdminSession({ role: 'admin', token: 'x' }), true);
    assert.equal(isLegacyAdminSession({ role: 'candidate', token: 'x' }), false);
    assert.equal(isLegacyAdminSession(null), false);
  });

  it('the admin user is only set from server responses, never written to localStorage', () => {
    const ctx = read('features/auth/context/AuthContext.jsx');
    assert.match(ctx, /isLegacyAdminSession\(parsed\)/);
    const applyBody = ctx.slice(ctx.indexOf('const applyAdminSession'), ctx.indexOf('const clearAdminSession'));
    assert.doesNotMatch(applyBody, /setStoredUserInfo/);
    assert.match(read('features/admin/pages/AdminPortalGate.jsx'), /isAdminSession/);
  });
});

describe('AT-16: admin routing', () => {
  it('recognises the portal login sub-path', () => {
    assert.equal(isPortalLoginPath('/ops/login', '/ops'), true);
    assert.equal(isPortalLoginPath('/OPS/login/', '/ops'), true);
    assert.equal(isPortalLoginPath('/ops', '/ops'), false);
    assert.equal(isPortalLoginPath('/ops/login', null), false);
  });

  it('admins on "/" are redirected to the portal instead of rendering the admin dashboard there', () => {
    const dashboard = read('pages/Dashboard.jsx');
    assert.match(dashboard, /role === 'admin'[\s\S]*Navigate to=\{adminPortalPath\}/);
    assert.doesNotMatch(dashboard, /AdminDashboardPage/);
  });
});

describe('AT-17: the admin dashboard is a separate lazy chunk', () => {
  it('only AdminPortalGate references AdminDashboardPage, through a dynamic import', () => {
    const importers = walk(SRC)
      .filter((f) => /\.jsx?$/.test(f) && !f.endsWith('AdminDashboardPage.jsx'))
      .filter((f) => /AdminDashboardPage/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f).replace(/\\/g, '/'));
    assert.deepEqual(importers, ['features/admin/pages/AdminPortalGate.jsx']);
    const gate = read('features/admin/pages/AdminPortalGate.jsx');
    assert.match(gate, /lazy\(\(\) => import\('\.\/AdminDashboardPage'\)\)/);
    assert.doesNotMatch(gate, /^import AdminDashboardPage/m);
  });
});

describe('AT-18: session expiry and CSRF handling', () => {
  it('maps server responses that end an admin session', () => {
    const err = (status, code) => ({ response: { status, data: { code } } });
    assert.equal(adminSessionEndCode(err(401, ADMIN_SESSION_INVALID)), ADMIN_SESSION_INVALID);
    assert.equal(adminSessionEndCode(err(401, ADMIN_SESSION_MIGRATED)), ADMIN_SESSION_MIGRATED);
    assert.equal(adminSessionEndCode(err(403, CSRF_INVALID)), CSRF_INVALID);
    assert.equal(adminSessionEndCode(err(401, undefined)), null, 'plain 401 (e.g. wrong password) is not a session end');
    assert.equal(adminSessionEndCode(err(403, undefined)), null, 'role 403 is not a session end');
    assert.equal(adminSessionEndCode(new Error('network')), null);
  });

  it('adds the CSRF header to state-changing requests only', () => {
    assert.equal(withAdminCsrf({ method: 'post', headers: {} }, 'tok').headers['X-CSRF-Token'], 'tok');
    assert.equal(withAdminCsrf({ method: 'DELETE' }, 'tok').headers['X-CSRF-Token'], 'tok');
    assert.equal(withAdminCsrf({ method: 'get', headers: {} }, 'tok').headers['X-CSRF-Token'], undefined);
    assert.equal(withAdminCsrf({ method: 'put', headers: {} }, null).headers['X-CSRF-Token'], undefined);
    const set = [];
    const axiosHeaders = { set: (k, v) => set.push([k, v]) };
    const cfg = withAdminCsrf({ method: 'patch', headers: axiosHeaders }, 'tok');
    assert.equal(cfg.headers, axiosHeaders, 'keeps the AxiosHeaders instance');
    assert.deepEqual(set, [['X-CSRF-Token', 'tok']]);
  });

  it('the question builder unsaved-changes guard is still wired up', () => {
    assert.match(read('features/exam/pages/QuestionBuilderPage.jsx'), /useBlocker/);
  });
});
