import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import {
  authenticateAdmin,
  csrfTokenFor,
  formatAdminUser,
  revokeAdminSession
} from './adminAuth.service.js';
import {
  ADMIN_COOKIE_NAME,
  getAdminPortalPath,
  matchesAdminPortalPath,
  useSecureCookies
} from '../../config/security.js';

// The cookie is scoped to /api so every admin API (users, quizzes, feedback,
// settings, ...) receives it, and never to the frontend's own paths.
export const adminCookieOptions = () => ({
  httpOnly: true,
  secure: useSecureCookies(),
  sameSite: 'strict',
  path: '/api'
});

const requestContext = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') });

export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const result = await authenticateAdmin({ email, password, ...requestContext(req) });
    res.cookie(ADMIN_COOKIE_NAME, result.token, { ...adminCookieOptions(), maxAge: result.maxAgeMs });
    res.set('Cache-Control', 'no-store');
    // The token itself stays in the HttpOnly cookie and is never in the body.
    res.json({
      user: result.user,
      csrfToken: result.csrfToken,
      expiresAt: result.expiresAt,
      portalPath: result.portalPath
    });
  } catch (error) {
    if (error?.retryAfterSeconds) res.set('Retry-After', String(error.retryAfterSeconds));
    sendErrorResponse(res, error);
  }
};

export const adminMe = (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    user: formatAdminUser(req.user),
    csrfToken: csrfTokenFor(req.adminSession.jti),
    expiresAt: req.adminSession.expiresAt,
    portalPath: getAdminPortalPath()
  });
};

export const adminLogout = async (req, res) => {
  try {
    await revokeAdminSession(req.adminSession, req.user, requestContext(req));
    res.clearCookie(ADMIN_COOKIE_NAME, adminCookieOptions());
    res.json({ message: 'Signed out' });
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

// Tells the SPA whether a path is the admin portal, so the portal path lives
// only in the backend environment and is not compiled into the frontend
// bundle. This is convenience, not protection: every admin API is guarded.
export const adminPortalCheck = (req, res) => {
  const path = req.body?.path;
  res.set('Cache-Control', 'no-store');
  res.json({ isAdminPortal: matchesAdminPortalPath(path) });
};
