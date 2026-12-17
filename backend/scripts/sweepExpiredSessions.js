// Scheduled cleanup worker: finalizes in-progress exam sessions that are past
// their deadline (or belong to an unapproved quiz), scoring only the answers
// saved in time. Separate process; server.js is not involved.
//
//   node scripts/sweepExpiredSessions.js            # runs every 60 s until stopped (Ctrl+C / SIGTERM)
//   node scripts/sweepExpiredSessions.js --once     # one pass, then exits (for cron / Task Scheduler)
//   node scripts/sweepExpiredSessions.js --uri <mongodb-uri> [--once] [--interval 60]
//
// Safe to run on several machines at once: every finalization is an atomic,
// status-guarded update, so each session is finalized at most once.
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { sweepStaleSessions } from '../src/modules/exam-sessions/session.service.js';
import { describeMongoTarget } from '../src/shared/utils/mongoTarget.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const once = args.includes('--once');
const intervalSeconds = Number(argValue('--interval') || 60);
const mongoUri = argValue('--uri') || process.env.MONGO_URI;

const log = (message) => console.log(`[${new Date().toISOString()}] ${message}`);

const runPass = async () => {
  const s = await sweepStaleSessions();
  const finalized = s.finalizedExpired + s.finalizedUnapproved;
  if (finalized > 0 || s.orphaned > 0 || s.skippedPaused > 0 || once) {
    // Counts only: never answers or personal data.
    log(`sweep: scanned=${s.scanned} finalizedExpired=${s.finalizedExpired} finalizedUnapproved=${s.finalizedUnapproved} skippedPaused=${s.skippedPaused} notExpired=${s.notExpired} orphaned=${s.orphaned} alreadyFinalized=${s.alreadyFinalized}`);
  }
};

const main = async () => {
  if (!mongoUri) {
    console.error('No connection string: pass --uri <mongodb-uri> or set MONGO_URI.');
    process.exit(1);
  }
  if (!Number.isFinite(intervalSeconds) || intervalSeconds < 10) {
    console.error('--interval must be at least 10 seconds.');
    process.exit(1);
  }
  log(`Target: ${describeMongoTarget(mongoUri)}; ${once ? 'single pass' : `every ${intervalSeconds} s`}`);
  await mongoose.connect(mongoUri);

  if (once) {
    try {
      await runPass();
    } finally {
      await mongoose.disconnect();
    }
    return;
  }

  let running = false; // never overlap passes inside this process
  let stopping = false;
  const tick = async () => {
    if (running || stopping) return;
    running = true;
    try {
      await runPass();
    } catch (err) {
      log(`sweep failed: ${err.message}`); // keep the worker alive; next tick retries
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalSeconds * 1000);
  await tick();

  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    log(`${signal} received; stopping after the current pass`);
    while (running) await new Promise((r) => setTimeout(r, 100));
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

main().catch((err) => {
  console.error('Sweep worker failed to start:', err.message);
  process.exit(1);
});
