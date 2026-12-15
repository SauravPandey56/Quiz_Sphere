import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import User from '../src/modules/users/user.model.js';
import { migrateBase64ProfileImages } from '../src/shared/utils/profileImageStorage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run') || !args.includes('--execute');
const allowProd = args.includes('--allow-production');

const run = async () => {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('Error: MONGO_URI is not set in environment.');
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production' && !allowProd && !isDryRun) {
    console.error('Refusing to execute live migration in NODE_ENV=production without --allow-production.');
    process.exit(1);
  }

  console.log(`Starting profile image migration (${isDryRun ? 'DRY RUN' : 'EXECUTE'})...`);

  await mongoose.connect(mongoUri);
  try {
    const summary = await migrateBase64ProfileImages({
      userModel: User,
      dryRun: isDryRun
    });

    console.log('Migration summary:', JSON.stringify(summary, null, 2));
    if (summary.failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
