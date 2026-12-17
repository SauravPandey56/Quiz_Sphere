import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../users/user.model.js';
import AdminSession from './adminSession.model.js';
import { findActiveBlock, registerFailure, clearFailures } from './loginThrottle.service.js';
import { AUDIT_ACTIONS, recordAudit } from '../audit/auditLog.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { getHmacVerifyKey } from '../../shared/utils/jwtVerifyKey.js';
import {
  ADMIN_TOKEN_AUDIENCE,
  ADMIN_TOKEN_TYPE,
  JWT_ALGORITHMS,
  JWT_ISSUER,
  getAdminJwtSecret,
  getAdminLoginLimits,
  getAdminPortalPath,
  getAdminSessionTtlMinutes
} from '../../config/security.js';

const INVALID_CREDENTIALS = 'Invalid email or password';
// Compared against when the email has no admin, so a miss costs the same
// bcrypt time as a wrong password (no account enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('quizsphere-admin-timing-equalizer', 10);

export const formatAdminUser = (user) => ({
  _id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  profileImage: user.profileImage || ''
});

// CSRF token bound to one session: HMAC of its id. Derivable by the server at
// any time (so /me can return it after a reload), unguessable without the
// secret, and useless without the HttpOnly session cookie.
export const csrfTokenFor = (jti) =>
  crypto.createHmac('sha256', getAdminJwtSecret()).update(`csrf:${jti}`).digest('base64url');

export const isValidCsrfToken = (jti, provided) => {
  if (typeof provided !== 'string' || !provided) return false;
  const expected = Buffer.from(csrfTokenFor(jti));
  const actual = Buffer.from(provided);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const clientMeta = ({ ip, userAgent }) => ({
  ip: typeof ip === 'string' ? ip.slice(0, 64) : '',
  userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : ''
});

// Creates the server-side session row and the signed cookie token.
export const issueAdminSession = async (user, context = {}) => {
  const ttlMinutes = getAdminSessionTtlMinutes();
  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
  await AdminSession.create({ jti, user: user._id, expiresAt, ...clientMeta(context) });
  const token = jwt.sign(
    { typ: ADMIN_TOKEN_TYPE },
    getAdminJwtSecret(),
    {
      algorithm: JWT_ALGORITHMS[0],
      subject: user._id.toString(),
      jwtid: jti,
      audience: ADMIN_TOKEN_AUDIENCE,
      issuer: JWT_ISSUER,
      expiresIn: ttlMinutes * 60
    }
  );
  return { token, csrfToken: csrfTokenFor(jti), expiresAt, maxAgeMs: ttlMinutes * 60 * 1000 };
};

/**
 * Admin-only login. Every failure (unknown email, wrong password, non-admin
 * account, deactivated admin) returns the same 401 so the endpoint reveals
 * nothing about which accounts exist or are administrators.
 */
export const authenticateAdmin = async ({ email, password, ip, userAgent }) => {
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    throw new ServiceError(400, 'Email and password are required');
  }
  if (email.length > 254 || password.length > 256) {
    throw new ServiceError(401, INVALID_CREDENTIALS);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const limits = getAdminLoginLimits();
  const windowMs = limits.windowMinutes * 60 * 1000;
  const ipKey = `admin-ip:${ip || 'unknown'}`;
  const emailKey = `admin-email:${normalizedEmail}`;

  const blockedUntil = await findActiveBlock([
    { key: ipKey, max: limits.maxPerIp },
    { key: emailKey, max: limits.maxPerEmail }
  ]);
  if (blockedUntil) {
    const error = new ServiceError(429, 'Too many sign-in attempts. Please try again later.');
    error.retryAfterSeconds = Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000));
    throw error;
  }

  const user = await User.findOne({ email: normalizedEmail });
  const passwordMatches = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  const isAdmin = Boolean(user && user.role === 'admin');

  if (!isAdmin || !passwordMatches || !user.isActive) {
    await Promise.all([registerFailure(ipKey, windowMs), registerFailure(emailKey, windowMs)]);
    await recordAudit({
      action: AUDIT_ACTIONS.ADMIN_LOGIN_FAILED,
      targetType: 'AdminLogin',
      targetId: isAdmin ? user._id : null,
      meta: clientMeta({ ip, userAgent })
    });
    throw new ServiceError(401, INVALID_CREDENTIALS);
  }

  await clearFailures(emailKey);
  const session = await issueAdminSession(user, { ip, userAgent });
  await recordAudit({
    action: AUDIT_ACTIONS.ADMIN_LOGIN_SUCCEEDED,
    actor: user._id,
    actorRole: 'admin',
    targetType: 'AdminLogin',
    targetId: user._id,
    meta: clientMeta({ ip, userAgent })
  });

  return { ...session, user: formatAdminUser(user), portalPath: getAdminPortalPath() };
};

/**
 * Verifies an admin cookie token. Returns { user, session } or throws a
 * ServiceError(401). Checks signature, algorithm, audience, issuer, token
 * type, the server-side session row, and the account's current state.
 */
export const verifyAdminToken = async (token) => {
  let decoded;
  try {
    decoded = jwt.verify(token, getHmacVerifyKey(getAdminJwtSecret()), {
      algorithms: JWT_ALGORITHMS,
      audience: ADMIN_TOKEN_AUDIENCE,
      issuer: JWT_ISSUER
    });
  } catch {
    throw new ServiceError(401, 'Admin session expired or invalid. Please sign in again.');
  }
  if (decoded.typ !== ADMIN_TOKEN_TYPE || !decoded.jti || !decoded.sub) {
    throw new ServiceError(401, 'Admin session expired or invalid. Please sign in again.');
  }

  const session = await AdminSession.findOne({
    jti: decoded.jti,
    revokedAt: null,
    expiresAt: { $gt: new Date() }
  });
  if (!session || session.user.toString() !== decoded.sub) {
    throw new ServiceError(401, 'Admin session expired or invalid. Please sign in again.');
  }

  const user = await User.findById(decoded.sub).select('-password');
  if (!user || user.role !== 'admin' || !user.isActive) {
    throw new ServiceError(401, 'Admin session expired or invalid. Please sign in again.');
  }
  if (user.passwordChangedAt && decoded.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (changedAtSec > decoded.iat) {
      throw new ServiceError(401, 'Admin session expired or invalid. Please sign in again.');
    }
  }
  return { user, session };
};

export const revokeAdminSession = async (session, user, context = {}) => {
  await AdminSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await recordAudit({
    action: AUDIT_ACTIONS.ADMIN_LOGOUT,
    actor: user._id,
    actorRole: 'admin',
    targetType: 'AdminLogin',
    targetId: user._id,
    meta: clientMeta(context)
  });
};

// Used when the primary admin's credentials change (seedAdmin.js).
export const revokeAllAdminSessions = async (userId) => {
  const result = await AdminSession.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  return result.modifiedCount ?? 0;
};
