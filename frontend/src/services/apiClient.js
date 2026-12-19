import axios from 'axios';
import {
  ADMIN_SESSION_ENDED_EVENT,
  adminSessionEndCode,
  withAdminCsrf,
} from '../features/admin/utils/adminSession.js';

const USER_INFO_STORAGE_KEY = 'userInfo';

export const getStoredUserInfo = () => {
  try {
    const raw = localStorage.getItem(USER_INFO_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUserInfo = (userInfo) => {
  localStorage.setItem(USER_INFO_STORAGE_KEY, JSON.stringify(userInfo));
};

export const clearStoredUserInfo = () => {
  localStorage.removeItem(USER_INFO_STORAGE_KEY);
};

// Admin CSRF token, kept in memory only (re-fetched from /api/admin/auth/me
// after a reload). The admin session itself is an HttpOnly cookie.
let adminCsrfToken = null;

export const setAdminCsrfToken = (token) => {
  adminCsrfToken = token || null;
  if (adminCsrfToken) axios.defaults.headers.common['X-CSRF-Token'] = adminCsrfToken;
  else delete axios.defaults.headers.common['X-CSRF-Token'];
};

// Cookies are needed for the admin session; harmless for Bearer users.
axios.defaults.withCredentials = true;

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  withCredentials: true,
});

apiClient.interceptors.request.use(
  (rawConfig) => {
    const config = withAdminCsrf(rawConfig, adminCsrfToken);
    if (!config.headers?.Authorization) {
      const stored = getStoredUserInfo();
      if (stored?.token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${stored.token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Fired when the server rejects a candidate/examiner Bearer login (expired,
// signed with an old JWT_SECRET, user deactivated, password changed). AuthContext
// signs the user out so they are not left on a page whose saves all fail.
export const USER_SESSION_ENDED_EVENT = 'quizsphere:user-session-ended';

const isRejectedBearerLogin = (error) => {
  if (error?.response?.status !== 401) return false;
  const sentBearer = String(error.config?.headers?.Authorization || '').startsWith('Bearer ');
  const message = String(error.response?.data?.message || '');
  return sentBearer && message.startsWith('Not authorized');
};

// Tells AuthContext when the server ended an admin session (expired, revoked,
// legacy Bearer token, or CSRF mismatch).
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const code = adminSessionEndCode(error);
    if (code && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ADMIN_SESSION_ENDED_EVENT, { detail: { code } }));
    } else if (isRejectedBearerLogin(error) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(USER_SESSION_ENDED_EVENT));
    }
    return Promise.reject(error);
  }
);

/**
 * Keeps legacy direct-axios callers synchronized with the active JWT token
 * until all remaining pages are migrated to apiClient in Phase 5.
 */
export const setAuthToken = (token) => {
  if (token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete axios.defaults.headers.common['Authorization'];
  }
};

export const clearAuthToken = () => {
  delete axios.defaults.headers.common['Authorization'];
};

export default apiClient;
