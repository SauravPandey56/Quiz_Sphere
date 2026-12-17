// Safety guard for every load-test script.
//
// Load tests may only touch a LOCAL MongoDB database whose name starts with
// "quizsphere_loadtest", and an API on a loopback address. Anything else
// (Atlas, mongodb+srv, remote hosts, other database names) aborts the process
// before a connection is opened. backend/.env is never read by these scripts.
import { describeMongoTarget, isLocalMongoTarget } from '../src/shared/utils/mongoTarget.js';

export const DEFAULT_LOADTEST_URI = 'mongodb://127.0.0.1:27017/quizsphere_loadtest';
const DB_NAME = /^quizsphere_loadtest[a-z0-9_]*$/;

export const loadTestDbName = (uri) => {
  const match = typeof uri === 'string' && uri.match(/^mongodb:\/\/[^/]+\/([^?]+)/);
  return match ? match[1] : null;
};

export const assertLoadTestMongo = (uri) => {
  const problems = [];
  if (typeof uri !== 'string' || !uri.startsWith('mongodb://')) problems.push('only plain mongodb:// URIs are allowed (no mongodb+srv / Atlas)');
  if (!isLocalMongoTarget(uri)) problems.push('host must be 127.0.0.1, localhost or [::1]');
  if (/@/.test(uri || '')) problems.push('credentials in the URI are not allowed for load tests');
  const db = loadTestDbName(uri);
  if (!db || !DB_NAME.test(db)) problems.push('database name must start with "quizsphere_loadtest"');
  if (problems.length) {
    throw new Error(`Refusing load-test database ${describeMongoTarget(uri)}: ${problems.join('; ')}`);
  }
  return db;
};

export const assertLoopbackUrl = (url) => {
  if (!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(url || '')) {
    throw new Error(`Refusing load-test target ${url}: only http://127.0.0.1:<port> is allowed`);
  }
};

// Process-level guard: the variables that point at real infrastructure must
// not be inherited by load-test processes.
export const scrubInheritedEnv = (env) => {
  const clean = { ...env };
  for (const key of Object.keys(clean)) {
    if (/^(MONGO|ADMIN_|JWT_|ENCRYPTION_|CORS_|COOKIE_|TRUST_PROXY|NODE_ENV|PORT)/.test(key)) delete clean[key];
  }
  return clean;
};
