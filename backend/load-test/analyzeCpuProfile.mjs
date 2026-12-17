// Load-test only: summarises a .cpuprofile written by cpuProfile.preload.mjs.
// Usage: node load-test/analyzeCpuProfile.mjs results/cpu-<label>.cpuprofile [fromSec] [toSec]
// Prints main-thread CPU by category, package/file, self-time function and
// inclusive time of app functions. fromSec/toSec restrict to a time window
// (seconds since profiling started).
import fs from 'node:fs';

const [file, fromArg, toArg] = process.argv.slice(2);
const prof = JSON.parse(fs.readFileSync(file, 'utf8'));
const byId = new Map(prof.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);

// Per-sample time: timeDeltas[i] is the gap before sample i; attribute the
// following delta to sample i (standard DevTools convention).
const samples = prof.samples;
const deltas = prof.timeDeltas;
const t = [];
let acc = 0;
for (let i = 0; i < samples.length; i += 1) { acc += deltas[i]; t.push(acc); }
const from = fromArg ? Number(fromArg) * 1e6 : -Infinity;
const to = toArg ? Number(toArg) * 1e6 : Infinity;

const selfUs = new Map();
let total = 0;
let idle = 0;
for (let i = 0; i < samples.length; i += 1) {
  if (t[i] < from || t[i] > to) continue;
  const dur = i + 1 < samples.length ? deltas[i + 1] : 0;
  const n = byId.get(samples[i]);
  const fn = n.callFrame.functionName;
  if (fn === '(idle)') { idle += dur; continue; }
  total += dur;
  selfUs.set(n.id, (selfUs.get(n.id) || 0) + dur);
}

const where = (cf) => {
  const u = cf.url || '';
  if (!u) return cf.functionName.startsWith('(') ? cf.functionName : '(native/V8)';
  if (u.startsWith('node:')) return u.split('/')[0] === 'node:internal' ? `node:${u.split('/')[1]}` : u;
  const m = u.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (m) return `pkg:${m[1]}`;
  const s = u.match(/backend\/(src\/.*|server\.js)$/);
  return s ? `app:${s[1]}` : u.replace(/^file:\/\/\//, '');
};
const category = (w) => {
  if (w.startsWith('app:')) return 'app code';
  if (/pkg:(mongoose|mongodb|bson|mquery|kareem|sift|mpath)/.test(w)) return 'Mongoose / MongoDB driver / BSON';
  if (/pkg:(express|router|body-parser|raw-body|qs|send|finalhandler|path-to-regexp|cookie|cookie-parser|on-finished|content-type|type-is|accepts|negotiator|vary|depd)/.test(w)) return 'Express & request parsing';
  if (/pkg:(morgan|debug)/.test(w)) return 'Request logging (morgan)';
  if (/pkg:(jsonwebtoken|jws|jwa|ecdsa-sig-formatter|safe-buffer|buffer-equal-constant-time)/.test(w)) return 'JWT verification';
  if (/pkg:(helmet|cors|express-rate-limit)/.test(w)) return 'Security middleware';
  if (w.startsWith('pkg:')) return `other packages (${w.slice(4)})`;
  if (w === '(garbage collector)') return 'Garbage collection';
  if (w === '(program)') return 'V8/Node internal (program)';
  if (w.startsWith('node:')) return 'Node core (streams, net, crypto, fs)';
  return 'Native / V8 builtins';
};

const sum = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]);
const pct = (us) => `${((us / total) * 100).toFixed(1)}%`;
const ms = (us) => `${(us / 1000).toFixed(0)} ms`;

const byWhere = new Map();
const byCat = new Map();
const byFn = new Map();
for (const [id, us] of selfUs) {
  const cf = byId.get(id).callFrame;
  const w = where(cf);
  byWhere.set(w, (byWhere.get(w) || 0) + us);
  byCat.set(category(w), (byCat.get(category(w)) || 0) + us);
  const key = `${cf.functionName || '(anonymous)'}  ${w}:${cf.lineNumber + 1}`;
  byFn.set(key, (byFn.get(key) || 0) + us);
}

// Inclusive time for app functions and for selected library entry points
// (counted once per sample even if recursive).
const incl = new Map();
for (let i = 0; i < samples.length; i += 1) {
  if (t[i] < from || t[i] > to) continue;
  const dur = i + 1 < samples.length ? deltas[i + 1] : 0;
  if (byId.get(samples[i]).callFrame.functionName === '(idle)') continue;
  const seen = new Set();
  for (let id = samples[i]; id !== undefined; id = parent.get(id)) {
    const cf = byId.get(id).callFrame;
    const w = where(cf);
    if (!w.startsWith('app:') && !/pkg:(morgan|jsonwebtoken|bcrypt)$/.test(w)) continue;
    const key = `${cf.functionName || '(anonymous)'}  ${w}:${cf.lineNumber + 1}`;
    if (seen.has(key)) continue;
    seen.add(key);
    incl.set(key, (incl.get(key) || 0) + dur);
  }
}

const wall = (Math.min(to, t[t.length - 1]) - Math.max(from, 0)) / 1e6;
console.log(`profile: ${file}`);
console.log(`window: ${Number.isFinite(from) ? from / 1e6 : 0}s → ${Number.isFinite(to) ? to / 1e6 : (t[t.length - 1] / 1e6).toFixed(0)}s (${wall.toFixed(0)} s wall)`);
console.log(`main-thread busy: ${ms(total)} (${((total / (wall * 1e6)) * 100).toFixed(1)}% of one core), idle: ${ms(idle)}\n`);
console.log('== By category (self time) ==');
for (const [k, v] of sum(byCat)) console.log(`${pct(v).padStart(6)}  ${ms(v).padStart(9)}  ${k}`);
console.log('\n== By package / file (self time, top 25) ==');
for (const [k, v] of sum(byWhere).slice(0, 25)) console.log(`${pct(v).padStart(6)}  ${ms(v).padStart(9)}  ${k}`);
console.log('\n== Top self-time functions (top 30) ==');
for (const [k, v] of sum(byFn).slice(0, 30)) console.log(`${pct(v).padStart(6)}  ${ms(v).padStart(9)}  ${k}`);
console.log('\n== App functions and logging/JWT by inclusive time (top 30) ==');
for (const [k, v] of sum(incl).slice(0, 30)) console.log(`${pct(v).padStart(6)}  ${ms(v).padStart(9)}  ${k}`);
