// Central security configuration read from the backend environment.
// Nothing here ever logs or returns a secret value; validation messages name
// the variable only.
import { validatePassword } from '../shared/utils/validatePassword.js';

export const JWT_ALGORITHMS = ['HS256'];
export const JWT_ISSUER = 'quizsphere';
export const ADMIN_TOKEN_AUDIENCE = 'quizsphere-admin';
export const ADMIN_TOKEN_TYPE = 'admin';

export const ADMIN_COOKIE_NAME = 'qs_admin_session';
export const CSRF_HEADER = 'x-csrf-token';

export const DEFAULT_ADMIN_PORTAL_PATH = '/secure-admin-portal';

// Frontend routes the admin portal must never shadow.
const RESERVED_PATH_PREFIXES = ['/api', '/uploads', '/login', '/register', '/attempt', '/quizzes'];
const PORTAL_PATH_REGEX = /^\/[a-z0-9][a-z0-9-_]{2,63}(\/[a-z0-9][a-z0-9-_]{0,63})?$/;

export const isProduction = () => process.env.NODE_ENV === 'production';

// Normalizes ADMIN_PORTAL_PATH: lower-case, leading slash, no trailing slash.
// Falls back to the default when unset or invalid (invalid values are also
// reported by validateSecurityConfig so production refuses to start).
export const getAdminPortalPath = () => {
  const raw = (process.env.ADMIN_PORTAL_PATH || '').trim().toLowerCase();
  if (!raw) return DEFAULT_ADMIN_PORTAL_PATH;
  const normalized = `/${raw.replace(/^\/+|\/+$/g, '')}`;
  return isValidPortalPath(normalized) ? normalized : DEFAULT_ADMIN_PORTAL_PATH;
};

export const isValidPortalPath = (path) =>
  PORTAL_PATH_REGEX.test(path)
  && !RESERVED_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

// Matches the portal itself and its /login sub-page; trailing slashes and case
// are ignored, query strings must already be stripped.
export const matchesAdminPortalPath = (candidate) => {
  if (typeof candidate !== 'string' || candidate.length > 200) return false;
  const path = candidate.trim().toLowerCase().replace(/\/+$/, '') || '/';
  const portal = getAdminPortalPath();
  return path === portal || path === `${portal}/login`;
};

const toPositiveInt = (value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

// Admin session lifetime in minutes (default 30, between 5 and 720).
export const getAdminSessionTtlMinutes = () =>
  toPositiveInt(process.env.ADMIN_SESSION_TTL_MINUTES, 30, { min: 5, max: 720 });

export const getAdminLoginLimits = () => ({
  windowMinutes: toPositiveInt(process.env.ADMIN_LOGIN_WINDOW_MINUTES, 15, { max: 1440 }),
  maxPerEmail: toPositiveInt(process.env.ADMIN_LOGIN_MAX_PER_EMAIL, 5, { max: 100 }),
  maxPerIp: toPositiveInt(process.env.ADMIN_LOGIN_MAX_PER_IP, 10, { max: 1000 }),
});

// Candidate/examiner login (POST /api/auth/login). Only FAILED logins count,
// after the password check, and the main key is account + IP, so a shared
// campus/NAT IP never locks out a room of students (Phase F, B-0).
//   perAccountIp   failures for one email from one IP        (brute force)
//   perAccount     failures for one email from any IP        (distributed)
//   perIp          failures for any email from one IP        (credential stuffing)
//   requestsPerIp  all login requests from one IP            (flood ceiling)
export const getLoginLimits = () => ({
  windowMinutes: toPositiveInt(process.env.LOGIN_WINDOW_MINUTES, 15, { max: 1440 }),
  maxPerAccountIp: toPositiveInt(process.env.LOGIN_MAX_FAILURES_PER_ACCOUNT_IP, 5, { max: 100 }),
  maxPerAccount: toPositiveInt(process.env.LOGIN_MAX_FAILURES_PER_ACCOUNT, 50, { max: 10000 }),
  maxPerIp: toPositiveInt(process.env.LOGIN_MAX_FAILURES_PER_IP, 200, { max: 100000 }),
  maxRequestsPerIp: toPositiveInt(process.env.LOGIN_MAX_REQUESTS_PER_IP, 5000, { max: 1000000 }),
});

// Admin tokens may be signed with a dedicated secret; falls back to JWT_SECRET.
export const getAdminJwtSecret = () => process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;

// TRUST_PROXY must be the exact number of proxy hops in front of the app.
// Unset/0 keeps Express' default (do not trust X-Forwarded-For).
export const getTrustProxyHops = () => toPositiveInt(process.env.TRUST_PROXY, 0, { min: 0, max: 10 });

// Cookies are Secure unless explicitly disabled for plain-http development.
// Browsers treat http://localhost as a secure context, so the default works
// for local development too.
export const useSecureCookies = () => !(process.env.COOKIE_SECURE === 'false' && !isProduction());

export const getCorsOrigins = () => (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

/**
 * Checks security-relevant environment settings. Returns { errors, warnings }
 * as arrays of messages that name variables but never print their values.
 * In production any error must stop the server.
 */
export const validateSecurityConfig = ({ production = isProduction() } = {}) => {
  const errors = [];
  const warnings = [];
  const problem = (message) => (production ? errors : warnings).push(message);

  const jwtSecret = process.env.JWT_SECRET || '';
  if (!jwtSecret) errors.push('JWT_SECRET is not set.');
  else if (jwtSecret.length < 32) problem('JWT_SECRET should be at least 32 characters of random data.');

  if (process.env.ADMIN_JWT_SECRET && process.env.ADMIN_JWT_SECRET.length < 32) {
    problem('ADMIN_JWT_SECRET should be at least 32 characters of random data.');
  }

  if (production && getCorsOrigins().length === 0) {
    errors.push('CORS_ORIGINS must list the allowed frontend origin(s) in production.');
  }
  if (production && process.env.COOKIE_SECURE === 'false') {
    errors.push('COOKIE_SECURE=false is not allowed in production.');
  }

  const rawPortal = (process.env.ADMIN_PORTAL_PATH || '').trim().toLowerCase();
  if (rawPortal && !isValidPortalPath(`/${rawPortal.replace(/^\/+|\/+$/g, '')}`)) {
    problem(`ADMIN_PORTAL_PATH is invalid; using ${DEFAULT_ADMIN_PORTAL_PATH}. Use 3–64 lower-case letters, digits, "-" or "_", and avoid reserved paths.`);
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    problem('ADMIN_EMAIL and ADMIN_PASSWORD should be set; the primary admin is managed from them.');
  } else if (!validatePassword(adminPassword)) {
    problem('ADMIN_PASSWORD does not meet the password policy.');
  }

  return { errors, warnings };
};
