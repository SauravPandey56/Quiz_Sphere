// Starts the real API (backend/server.js) for load tests with an explicit,
// isolated environment:
//   * cwd is load-test/.run, so dotenv finds no .env (backend/.env is never loaded)
//   * inherited MONGO_*/ADMIN_*/JWT_* style variables are removed
//   * MONGO_URI is the guarded local quizsphere_loadtest database
//   * NODE_ENV=production, so the production security checks and settings apply
// Usage: node load-test/startApi.mjs [port] [--cpu-prof <label>]   (stdout/stderr → .run/api.log)
//   --cpu-prof preloads cpuProfile.preload.mjs (load-test only; app code unchanged)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertLoadTestMongo, DEFAULT_LOADTEST_URI, scrubInheritedEnv } from './guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN_DIR = path.join(HERE, '.run');
const runEnv = JSON.parse(fs.readFileSync(path.join(RUN_DIR, 'env.json'), 'utf8'));
const port = process.argv[2] || '5100';
const profIdx = process.argv.indexOf('--cpu-prof');
const profLabel = profIdx > 0 ? (process.argv[profIdx + 1] || 'api') : null;
const uri = process.env.LOADTEST_MONGO_URI || DEFAULT_LOADTEST_URI;
assertLoadTestMongo(uri);

const env = {
  ...scrubInheritedEnv(process.env),
  NODE_ENV: 'production',
  PORT: port,
  MONGO_URI: uri,
  JWT_SECRET: runEnv.JWT_SECRET,
  ENCRYPTION_KEY: runEnv.ENCRYPTION_KEY,
  ADMIN_EMAIL: runEnv.ADMIN_EMAIL,
  ADMIN_PASSWORD: runEnv.ADMIN_PASSWORD,
  CORS_ORIGINS: 'http://localhost:5173',
  TRUST_PROXY: '0',
  ...(profLabel ? { LOADTEST_CPU_PROF_LABEL: profLabel } : {}),
};

if (fs.existsSync(path.join(RUN_DIR, '.env'))) throw new Error('Unexpected .env in load-test/.run; refusing to start.');

const log = fs.openSync(path.join(RUN_DIR, 'api.log'), 'a');
const child = spawn(process.execPath, [
  ...(profLabel ? ['--import', pathToFileURL(path.join(HERE, 'cpuProfile.preload.mjs')).href] : []),
  path.join(HERE, '..', 'server.js'),
], {
  cwd: RUN_DIR, env, stdio: ['ignore', log, log], detached: false,
});
fs.writeFileSync(path.join(RUN_DIR, 'api.pid'), String(child.pid));
console.log(`API pid ${child.pid} on http://127.0.0.1:${port} → ${uri.replace(/\/\/.*@/, '//')}`);
child.on('exit', (code) => { console.log(`API exited with code ${code}`); process.exit(code ?? 0); });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill());
