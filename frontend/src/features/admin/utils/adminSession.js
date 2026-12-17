// Pure helpers for the admin cookie session (no React, no DOM) so they can be
// unit tested with node:test.

// Server error codes (backend/src/shared/middleware/auth.js).
export const ADMIN_SESSION_MIGRATED = 'ADMIN_SESSION_MIGRATED';
export const ADMIN_SESSION_INVALID = 'ADMIN_SESSION_INVALID';
export const CSRF_INVALID = 'CSRF_INVALID';

export const ADMIN_SESSION_ENDED_EVENT = 'quizsphere:admin-session-ended';

// sessionStorage flags. They hold no secrets: the session itself lives in an
// HttpOnly cookie the page cannot read.
export const ADMIN_ACTIVE_FLAG = 'quizsphere_admin_active';
export const ADMIN_MIGRATED_FLAG = 'quizsphere_admin_migrated';

const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

// A stored (localStorage) session for an admin can only come from the old
// Bearer-token login, which the server no longer accepts for admins.
export const isLegacyAdminSession = (stored) => Boolean(stored && stored.role === 'admin');

// Adds the per-session CSRF header to state-changing requests.
export const withAdminCsrf = (config, csrfToken) => {
  if (!csrfToken || !UNSAFE_METHODS.has(String(config?.method || 'get').toLowerCase())) return config;
  // Axios passes an AxiosHeaders instance; keep it rather than replacing it.
  if (typeof config.headers?.set === 'function') config.headers.set('X-CSRF-Token', csrfToken);
  else config.headers = { ...(config.headers || {}), 'X-CSRF-Token': csrfToken };
  return config;
};

// Which server responses mean the admin session is over.
export const adminSessionEndCode = (error) => {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  if (status === 401 && (code === ADMIN_SESSION_MIGRATED || code === ADMIN_SESSION_INVALID)) return code;
  if (status === 403 && code === CSRF_INVALID) return code;
  return null;
};

// Only guests and admins may ask the server whether a path is the admin
// portal; signed-in candidates and examiners make no admin API calls.
export const shouldCheckAdminPortal = (user) => !user || user.role === 'admin';

export const portalLoginPath = (portalPath) => `${portalPath}/login`;

export const isPortalLoginPath = (pathname, portalPath) =>
  Boolean(portalPath) && pathname.replace(/\/+$/, '').toLowerCase() === portalLoginPath(portalPath);
