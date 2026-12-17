import React, { Suspense, lazy, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../../auth/context/AuthContext';
import { checkAdminPortalPath } from '../services/adminAuthService';
import { isPortalLoginPath, shouldCheckAdminPortal } from '../utils/adminSession';
import AdminLoginPage from './AdminLoginPage';

// Loaded only when the admin portal is actually shown, so the admin dashboard
// is not part of the bundle candidates and examiners download.
const AdminDashboardPage = lazy(() => import('./AdminDashboardPage'));

const Loading = () => (
  <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
    <div className="animate-pulse text-brand-500 font-semibold text-xl">Loading...</div>
  </div>
);

/**
 * Renders the admin portal for the path configured on the server
 * (ADMIN_PORTAL_PATH), and nothing for any other unknown path (the previous
 * behaviour). The path is a convenience, not a control: the dashboard's data
 * comes only from admin APIs that verify the admin cookie session server-side.
 */
const AdminPortalGate = () => {
  const { user, adminPortalPath } = useContext(AuthContext);
  const { pathname } = useLocation();
  // 'checking' | 'not-portal' | 'login' | 'dashboard'
  const [state, setState] = useState('checking');
  const isAdmin = user?.role === 'admin' && user?.isAdminSession;

  useEffect(() => {
    let cancelled = false;
    if (!shouldCheckAdminPortal(user)) {
      // Signed-in candidates/examiners: unknown path, no admin API calls.
      setState('not-portal');
      return undefined;
    }
    const resolve = async () => {
      try {
        const isPortal = await checkAdminPortalPath(pathname);
        if (cancelled) return;
        if (!isPortal) { setState('not-portal'); return; }
        // The admin user only ever comes from a server response (admin login
        // or /api/admin/auth/me at start-up), never from localStorage, so a
        // forged stored role cannot open the dashboard.
        setState(isAdmin ? 'dashboard' : 'login');
      } catch {
        if (!cancelled) setState('not-portal');
      }
    };
    resolve();
    return () => { cancelled = true; };
  }, [pathname, user, isAdmin]);

  if (state === 'checking') return <Loading />;
  if (state === 'not-portal') return null;

  if (state === 'login' || !isAdmin) {
    return <AdminLoginPage onSignedIn={() => setState('dashboard')} />;
  }

  if (isPortalLoginPath(pathname, adminPortalPath)) {
    return <Navigate to={adminPortalPath} replace />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] font-sans text-[var(--text)] flex overflow-hidden relative">
      <Suspense fallback={<Loading />}>
        <AdminDashboardPage />
      </Suspense>
    </div>
  );
};

export default AdminPortalGate;
