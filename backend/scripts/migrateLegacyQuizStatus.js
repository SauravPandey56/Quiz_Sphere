// One-time migration: quizzes with a missing/invalid `status` become DRAFT.
//
//   node scripts/migrateLegacyQuizStatus.js                 # DRY RUN (default): lists, changes nothing
//   node scripts/migrateLegacyQuizStatus.js --apply         # writes
//   node scripts/migrateLegacyQuizStatus.js --uri <mongodb-uri> [--apply]
//
// The connection string comes from --uri, else MONGO_URI (backend/.env). The
// target is printed without credentials before anything happens. Writing to a
// non-local database also requires --allow-production, and NODE_ENV=production
// always does. Take a backup first (see PHASE_E_PRODUCTION_READINESS_REPORT.md).
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { migrateLegacyQuizStatuses } from '../src/modules/quizzes/legacyStatusMigration.js';
import { describeMongoTarget, isLocalMongoTarget } from '../src/shared/utils/mongoTarget.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const allowProduction = args.includes('--allow-production');
const uriIndex = args.indexOf('--uri');
const mongoUri = uriIndex >= 0 ? args[uriIndex + 1] : process.env.MONGO_URI;

const run = async () => {
  if (!mongoUri) {
    console.error('No connection string: pass --uri <mongodb-uri> or set MONGO_URI.');
    process.exit(1);
  }
  const remote = !isLocalMongoTarget(mongoUri);
  console.log(`Target: ${describeMongoTarget(mongoUri)}${remote ? ' (NOT local)' : ' (local)'}`);
  console.log(`Mode:   ${apply ? 'APPLY (writes)' : 'DRY RUN (no writes)'}`);

  if (apply && (remote || process.env.NODE_ENV === 'production') && !allowProduction) {
    console.error('Refusing to write to a non-local or production database without --allow-production.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  try {
    const summary = await migrateLegacyQuizStatuses({ apply });
    for (const q of summary.quizzes) {
      console.log(`  ${q._id}  status=${q.status}  active=${q.isActive}  created=${q.createdAt ? new Date(q.createdAt).toISOString() : '?'}  "${q.title}"`);
    }
    console.log(`Found ${summary.found} legacy quiz(zes); migrated ${summary.migrated}; skipped ${summary.skipped}.`);
    if (!apply && summary.found > 0) console.log('Dry run only. Re-run with --apply to convert them to DRAFT.');
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
