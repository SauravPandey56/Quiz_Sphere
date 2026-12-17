// Samples MongoDB serverStatus (connections, opcounters, WiredTiger cache) and
// API health latency (a proxy for Node event-loop delay) every few seconds
// until load-test/.run/stop-monitor exists. Guarded to the local load-test DB.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { assertLoadTestMongo, assertLoopbackUrl, DEFAULT_LOADTEST_URI } from './guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STOP = path.join(HERE, '.run', 'stop-monitor');
const out = process.argv[2] || path.join(HERE, 'results', 'db.csv');
const base = process.argv[3] || 'http://127.0.0.1:5100';
const uri = process.env.LOADTEST_MONGO_URI || DEFAULT_LOADTEST_URI;
assertLoadTestMongo(uri);
assertLoopbackUrl(base);
fs.mkdirSync(path.dirname(out), { recursive: true });

await mongoose.connect(uri, { maxPoolSize: 2 });
const admin = mongoose.connection.db.admin();
fs.writeFileSync(out, 'time,health_ms,health_status,conn_current,conn_available,ops_insert,ops_query,ops_update,ops_getmore,ops_command,wt_cache_mb,active_reads,active_writes,queued_reads,queued_writes\n');
let prev = null;
while (!fs.existsSync(STOP)) {
  await new Promise((r) => setTimeout(r, 3000));
  const t = Date.now();
  let healthStatus = 'ERR';
  try { healthStatus = (await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(10000) })).status; } catch { /* timeout */ }
  const healthMs = Date.now() - t;
  const s = await admin.command({ serverStatus: 1 });
  const ops = s.opcounters;
  const last = prev;
  const d = (k) => (last ? Number(ops[k]) - Number(last[k]) : 0);
  prev = { ...ops };
  const gl = s.globalLock || {};
  fs.appendFileSync(out, [
    new Date(t).toISOString(), healthMs, healthStatus, s.connections.current, s.connections.available,
    d('insert'), d('query'), d('update'), d('getmore'), d('command'),
    Math.round((s.wiredTiger?.cache?.['bytes currently in the cache'] || 0) / 1048576),
    gl.activeClients?.readers ?? '', gl.activeClients?.writers ?? '', gl.currentQueue?.readers ?? '', gl.currentQueue?.writers ?? '',
  ].join(',') + '\n');
}
await mongoose.disconnect();
