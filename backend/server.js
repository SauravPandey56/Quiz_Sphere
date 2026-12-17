
import dotenv from 'dotenv';
import dns from 'node:dns';

dotenv.config();

// Workaround for local Node.js SRV DNS resolution issue
dns.setServers(['8.8.8.8', '1.1.1.1']);

import connectDB from './src/config/db.js';
import { getEncryptionKey } from './src/shared/utils/encryption.js';
import { seedInitialData } from './src/shared/utils/seedAdmin.js';
import seedSettings from './src/shared/utils/seedSettings.js';
import app from './src/app.js';
import { validateSecurityConfig } from './src/config/security.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    getEncryptionKey();

    // Refuse to start in production with unsafe security settings; in
    // development the same findings are printed as warnings. Messages name
    // variables only, never their values.
    const { errors, warnings } = validateSecurityConfig();
    warnings.forEach((message) => console.warn(`Security config warning: ${message}`));
    if (errors.length > 0) {
      throw new Error(`Unsafe security configuration: ${errors.join(' ')}`);
    }

    await connectDB();
    await seedInitialData();
    await seedSettings();

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
};

startServer();
