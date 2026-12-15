import rateLimit from 'express-rate-limit';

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
