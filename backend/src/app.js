import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import apiRoutes from './routes/index.js';
import { notFoundHandler, errorHandler } from './shared/middleware/errorHandler.js';
import { getCorsOrigins, getTrustProxyHops, isProduction } from './config/security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const createApp = () => {
  const app = express();
  app.disable('x-powered-by');

  // Exact proxy hop count only (never `true`), so req.ip cannot be spoofed
  // through X-Forwarded-For. Used by the login rate limiters.
  const trustProxyHops = getTrustProxyHops();
  if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);

  // Security headers. The API returns JSON only, so the strict default CSP
  // applies; frame-ancestors 'none' blocks clickjacking of any API page.
  app.use(helmet({
    contentSecurityPolicy: { directives: { 'frame-ancestors': ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));

  const allowedOrigins = getCorsOrigins();
  const LOOPBACK_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

  // Per-request CORS options. Cookies (the admin session) are only shared with
  // explicitly allowed origins, or loopback origins during development. Other
  // origins keep the previous behaviour: allowed only when CORS_ORIGINS is
  // empty, and never with credentials.
  app.use(cors((req, callback) => {
    const origin = req.header('Origin');
    if (!origin) return callback(null, { origin: false });
    if (allowedOrigins.includes(origin)) return callback(null, { origin: true, credentials: true });
    if (allowedOrigins.length === 0) {
      const credentials = !isProduction() && LOOPBACK_ORIGIN.test(origin);
      return callback(null, { origin: true, credentials });
    }
    // Omit the CORS headers so the browser blocks the response. Passing an
    // Error here turned every disallowed-origin request into a 500.
    return callback(null, { origin: false });
  }));
  app.use(cookieParser());

  app.use('/api/users/profile', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '100kb' }));
  // Profile images may be shown by a frontend on another site.
  app.use('/uploads', (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  }, express.static(path.resolve(__dirname, '../uploads')));
  app.use(morgan('dev'));

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

const app = createApp();

export default app;
