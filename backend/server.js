import dotenv from 'dotenv';
import connectDB from './src/config/db.js';
import { getEncryptionKey } from './src/shared/utils/encryption.js';
import { seedInitialData } from './src/shared/utils/seedAdmin.js';
import seedSettings from './src/shared/utils/seedSettings.js';
import app from './src/app.js';

dotenv.config();

// Fail fast instead of starting with an ephemeral answer-encryption key.
getEncryptionKey();

connectDB().then(() => {
  seedInitialData();
  seedSettings();
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
