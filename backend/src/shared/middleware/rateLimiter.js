import rateLimit from 'express-rate-limit';
import { getLoginLimits } from '../../config/security.js';

/**
 * NEW-SEC-01 — Authentication rate limiter.
 *
 * Limits each IP to `max` requests per `windowMs` on sensitive auth
 * endpoints (login, register, password-reset, OTP).
 *
 * Successful login requests (HTTP 2xx) are NOT counted so that only
 * failed / malicious attempts consume the budget.
 *
 * NOTE: `trust proxy` is NOT globally enabled.  The limiter uses the
 * direct `req.ip` which, behind a single reverse-proxy, is the
 * connection IP.  If the app is later deployed behind a load-balancer
 * or CDN, the operator must configure `app.set('trust proxy', …)`
 * with the exact number of trusted hops — never `true`.
 */

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,                   // 5 attempts per window per IP
  standardHeaders: true,    // RateLimit-* headers (draft-6)
  legacyHeaders: false,     // Disable X-RateLimit-* headers

  // Only count requests that did NOT result in a successful response.
  // This ensures successful logins do not eat into the budget.
  skipSuccessfulRequests: true,

  // Generic 429 response — deliberately vague to avoid enumeration.
  message: {
    message: 'Too many requests, please try again later.',
  },
});

/**
 * Phase F (B-0): flood ceiling for POST /api/auth/login.
 *
 * Login no longer uses `authLimiter`. That limiter counts every request on
 * arrival and only forgives successes after they finish, so more than 5
 * concurrent logins from one shared IP (a campus/NAT network) were refused,
 * and each refusal stayed counted, locking the whole IP out for 15 minutes.
 *
 * Failed-password brute force is now throttled per account + IP inside the
 * login service (MongoDB-backed, shared across instances). This limiter only
 * caps raw request volume per IP, high enough for a full exam room behind
 * one address (LOGIN_MAX_REQUESTS_PER_IP, default 5000 per window).
 */
const loginLimits = getLoginLimits();
export const loginFloodLimiter = rateLimit({
  windowMs: loginLimits.windowMinutes * 60 * 1000,
  max: loginLimits.maxRequestsPerIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many requests, please try again later.',
  },
});
