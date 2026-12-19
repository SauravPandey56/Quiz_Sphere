import React, { createContext, useState, useEffect, useCallback } from 'react';
import {
  clearAuthToken,
  clearStoredUserInfo,
  getStoredUserInfo,
  setAdminCsrfToken,
  setAuthToken,
  setStoredUserInfo,
  USER_SESSION_ENDED_EVENT,
} from '../../../services/apiClient';
import { loginRequest, registerRequest } from '../../../services/authService';
import {
  adminLoginRequest,
  adminLogoutRequest,
  fetchAdminSession,
} from '../../admin/services/adminAuthService';
import {
  ADMIN_ACTIVE_FLAG,
  ADMIN_MIGRATED_FLAG,
  ADMIN_SESSION_ENDED_EVENT,
  ADMIN_SESSION_MIGRATED,
  isLegacyAdminSession,
} from '../../admin/utils/adminSession';

export const AuthContext = createContext();

const readFlag = (key) => {
  try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
};
const writeFlag = (key, on) => {
  try {
    if (on) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch { /* storage unavailable */ }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Admin portal path, as reported by the server after an admin signs in.
  const [adminPortalPath, setAdminPortalPath] = useState(null);
  const [adminMigrationNotice, setAdminMigrationNotice] = useState(() => readFlag(ADMIN_MIGRATED_FLAG));
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  const applyAdminSession = useCallback((data) => {
    setAdminCsrfToken(data.csrfToken);
    setAdminPortalPath(data.portalPath || null);
    writeFlag(ADMIN_ACTIVE_FLAG, true);
    writeFlag(ADMIN_MIGRATED_FLAG, false);
    setAdminMigrationNotice(false);
    // Admin profile stays in memory only; nothing about it goes to localStorage.
    setUser({ ...data.user, isAdminSession: true });
  }, []);

  const clearAdminSession = useCallback(() => {
    setAdminCsrfToken(null);
    writeFlag(ADMIN_ACTIVE_FLAG, false);
  }, []);

  const markAdminMigrated = useCallback(() => {
    clearStoredUserInfo();
    clearAuthToken();
    writeFlag(ADMIN_MIGRATED_FLAG, true);
    setAdminMigrationNotice(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const parsed = getStoredUserInfo();
      if (isLegacyAdminSession(parsed)) {
        // Old 30-day Bearer admin session: the server rejects it now.
        markAdminMigrated();
      } else if (parsed) {
        setUser(parsed);
        setAuthToken(parsed.token);
      }

      // Restore an admin cookie session after a reload. Only attempted when
      // this tab signed in as admin, so other visitors make no admin calls.
      if (!parsed && readFlag(ADMIN_ACTIVE_FLAG)) {
        try {
          const data = await fetchAdminSession();
          if (!cancelled) applyAdminSession(data);
        } catch {
          if (!cancelled) clearAdminSession();
        }
      }
      if (!cancelled) setLoading(false);
    };
    init();
    return () => { cancelled = true; };
  }, [applyAdminSession, clearAdminSession, markAdminMigrated]);

  // The server ended the admin session (expired, revoked, legacy token, CSRF).
  useEffect(() => {
    const onEnded = (event) => {
      if (event.detail?.code === ADMIN_SESSION_MIGRATED) {
        markAdminMigrated();
        setUser(null);
        return;
      }
      setUser((prev) => {
        if (prev?.role !== 'admin') return prev;
        clearAdminSession();
        return null;
      });
    };
    window.addEventListener(ADMIN_SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(ADMIN_SESSION_ENDED_EVENT, onEnded);
  }, [clearAdminSession, markAdminMigrated]);

  // The server rejected the stored candidate/examiner token: sign out and
  // tell the login page why.
  useEffect(() => {
    const onEnded = () => {
      setUser((prev) => {
        if (!prev || prev.isAdminSession) return prev;
        clearStoredUserInfo();
        clearAuthToken();
        setSessionExpiredNotice(true);
        return null;
      });
    };
    window.addEventListener(USER_SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(USER_SESSION_ENDED_EVENT, onEnded);
  }, []);

  const login = async (email, password) => {
    const data = await loginRequest(email, password);
    setSessionExpiredNotice(false);
    setUser(data);
    setStoredUserInfo(data);
    setAuthToken(data.token);
    return data;
  };

  const adminLogin = async (email, password) => {
    const data = await adminLoginRequest(email, password);
    // Never keep a candidate/examiner Bearer session alongside the admin one.
    clearStoredUserInfo();
    clearAuthToken();
    applyAdminSession(data);
    return data;
  };

  const register = async (userData) => {
    const data = await registerRequest(userData);
    setUser(data);
    setStoredUserInfo(data);
    setAuthToken(data.token);
    return data;
  };

  const updateUser = (updatedFields) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedFields };
      // Admin sessions are cookie-based and kept in memory only.
      if (prev?.isAdminSession) return merged;
      let existingToken = prev?.token;
      if (!existingToken) {
        existingToken = getStoredUserInfo()?.token;
      }
      if (existingToken) {
        merged.token = existingToken;
      }
      setStoredUserInfo(merged);
      return merged;
    });
  };

  const logout = () => {
    if (user?.isAdminSession) {
      // Stop any session restore at once; then revoke the server-side session
      // (the response clears the cookie) and drop the CSRF token.
      writeFlag(ADMIN_ACTIVE_FLAG, false);
      adminLogoutRequest().catch(() => {}).finally(clearAdminSession);
    }
    setUser(null);
    clearStoredUserInfo();
    clearAuthToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        updateUser,
        loading,
        adminLogin,
        adminPortalPath,
        adminMigrationNotice,
        sessionExpiredNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
