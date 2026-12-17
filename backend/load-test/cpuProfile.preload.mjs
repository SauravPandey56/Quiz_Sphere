// Load-test only: CPU-profiles the API's main thread without touching app code.
// Loaded by startApi.mjs with `--import` when started as
//   node load-test/startApi.mjs 5100 --cpu-prof <label>
// Profiling starts when the API process starts. Create load-test/.run/cpu-prof-stop
// to stop it; the profile is written to load-test/results/cpu-<label>.cpuprofile
// (Chrome DevTools / speedscope format) and the API keeps running.
import fs from 'node:fs';
import path from 'node:path';
import inspector from 'node:inspector';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const label = process.env.LOADTEST_CPU_PROF_LABEL || 'api';
const stopFile = path.join(HERE, '.run', 'cpu-prof-stop');
const outFile = path.join(HERE, 'results', `cpu-${label}.cpuprofile`);
const intervalUs = Number(process.env.LOADTEST_CPU_PROF_INTERVAL_US || 1000);

try { fs.unlinkSync(stopFile); } catch { /* not present */ }

const session = new inspector.Session();
session.connect();
session.post('Profiler.enable', () => {
  session.post('Profiler.setSamplingInterval', { interval: intervalUs }, () => {
    session.post('Profiler.start', () => {
      process.stderr.write(`[cpu-prof] started (${intervalUs} µs), stop with ${stopFile}\n`);
    });
  });
});

const timer = setInterval(() => {
  if (!fs.existsSync(stopFile)) return;
  clearInterval(timer);
  session.post('Profiler.stop', (err, result) => {
    if (err) {
      process.stderr.write(`[cpu-prof] stop failed: ${err.message}\n`);
      return;
    }
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(result.profile));
    process.stderr.write(`[cpu-prof] wrote ${outFile}\n`);
    session.disconnect();
  });
}, 1000);
timer.unref();
