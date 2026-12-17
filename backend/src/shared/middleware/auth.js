import jwt from 'jsonwebtoken';
import User from '../../modules/users/user.model.js';
import { getHmacVerifyKey } from '../utils/jwtVerifyKey.js';
import { verifyAdminToken, isValidCsrfToken } from '../../modules/admin/adminAuth.service.js';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_TOKEN_TYPE,
  CSRF_HEADER,
  JWT_ALGORITHMS
} from '../../config/security.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Sent for admin Bearer tokens issued before the admin portal existed. The
// frontend clears its stored session and points the admin to the portal.
export const ADMIN_SESSION_MIGRATED = 'ADMIN_SESSION_MIGRATED';
export const CSRF_INVALID = 'CSRF_INVALID';
export const ADMIN_SESSION_INVALID = 'ADMIN_SESSION_INVALID';

// Admin cookie path: HttpOnly session cookie + per-session CSRF header on
// every state-changing request.
const authenticateAdminCookie = async (req, res, next, token) => {
  try {
    const { user, session } = await verifyAdminToken(token);
    if (!SAFE_METHODS.has(req.method) && !isValidCsrfToken(session.jti, req.get(CSRF_HEADER))) {
      return res.status(403).json({ message: 'Invalid or missing CSRF token', code: CSRF_INVALID });
    }
    req.user = user;
    req.adminSession = session;
    return next();
  } catch (error) {
    const status = Number(error?.statusCode) || 401;
    return res.status(status).json({
      message: error?.statusCode ? error.message : 'Not authorized, token failed',
      code: ADMIN_SESSION_INVALID
    });
  }
};

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];

      // Decode token (algorithm pinned: rejects alg "none" and RS/HS confusion)
      const decoded = jwt.verify(token, getHmacVerifyKey(process.env.JWT_SECRET), { algorithms: JWT_ALGORITHMS });

      // Admin session tokens are only accepted from the HttpOnly cookie.
      if (decoded.typ === ADMIN_TOKEN_TYPE) {
        return res.status(401).json({ message: 'Not authorized, token failed' });
      }

      // Get user from the token. A plain (lean) object: middleware and services
      // only read fields from req.user, and skipping Mongoose document
      // hydration on every request saves main-thread CPU (Phase F §19).
      // Lean reads don't apply schema defaults, so a missing isActive (legacy
      // record) counts as active, exactly like the schema default of true.
      req.user = await User.findById(decoded.id).select('-password').lean();

      if (!req.user || req.user.isActive === false) {
        return res.status(401).json({ message: 'Not authorized, user deactivated or not found' });
      }

      if (req.user.passwordChangedAt && decoded.iat) {
        const changedAtSec = Math.floor(new Date(req.user.passwordChangedAt).getTime() / 1000);
        if (changedAtSec > decoded.iat) {
          return res.status(401).json({ message: 'Not authorized, password recently changed. Please log in again.' });
        }
      }

      // Administrators authenticate only through the admin portal (cookie
      // session). Bearer tokens for admins, including 30-day tokens issued
      // before the portal existed, are no longer accepted.
      if (req.user.role === 'admin') {
        req.user = undefined;
        return res.status(401).json({
          message: 'Administrator sign-in has moved to the admin portal. Please sign in there again.',
          code: ADMIN_SESSION_MIGRATED
        });
      }

      next();
      return;
    } catch {
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  const adminCookie = req.cookies?.[ADMIN_COOKIE_NAME];
  if (adminCookie) {
    return authenticateAdminCookie(req, res, next, adminCookie);
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};

// Admin-portal endpoints: only the admin cookie session is accepted.
export const requireAdminSession = async (req, res, next) => {
  const adminCookie = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!adminCookie) {
    return res.status(401).json({ message: 'Not authorized, no admin session', code: ADMIN_SESSION_INVALID });
  }
  return authenticateAdminCookie(req, res, next, adminCookie);
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role ${req.user.role} is not authorized to access this route`
      });
    }
    next();
  };
};

// protect + admin role in one step, for new admin-only routers.
export const requireAdmin = [protect, authorize('admin')];
