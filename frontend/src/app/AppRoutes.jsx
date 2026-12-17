import React, { useContext } from 'react';
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  useRouteError,
} from 'react-router-dom';
import { AuthContext } from '../features/auth/context/AuthContext';
import ErrorBoundary from '../components/layout/ErrorBoundary';
import LoginPage from '../features/auth/pages/LoginPage';
import RegisterPage from '../features/auth/pages/RegisterPage';
import Layout from '../components/layout/Layout';
import Dashboard from '../pages/Dashboard';
import CandidateAttemptPage from '../features/exam/pages/CandidateAttemptPage';
import AttemptResultPage from '../features/exam/pages/AttemptResultPage';
import QuestionBuilderPage from '../features/exam/pages/QuestionBuilderPage';
import AdminPortalGate from '../features/admin/pages/AdminPortalGate';

// Same behavior as the former `user ? <Navigate to="/" /> : <Page />` elements:
// the check runs at render time so it reacts to login/logout.
const GuestOnly = ({ children }) => {
  const { user } = useContext(AuthContext);
  return user ? <Navigate to="/" /> : children;
};

// Data routers catch render errors in their own boundary. Re-throw into the
// app's ErrorBoundary so users see the same fallback UI as before the migration.
const RethrowRouteError = () => {
  throw useRouteError();
};

// A data router (createBrowserRouter) is required for useBlocker, which the
// Question Builder uses to guard unsaved changes on browser Back/Forward.
const router = createBrowserRouter([
  {
    errorElement: (
      <ErrorBoundary>
        <RethrowRouteError />
      </ErrorBoundary>
    ),
    children: [
      {
        path: '/login',
        element: (
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        ),
      },
      {
        path: '/register',
        element: (
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        ),
      },
      {
        // Protected Routes inside Layout
        element: <Layout />,
        children: [
          { path: '/', element: <Dashboard /> },
          { path: '/quizzes/:quizId/builder', element: <QuestionBuilderPage /> },
          { path: '/attempt/:attemptId', element: <CandidateAttemptPage /> },
          { path: '/attempt/:attemptId/result', element: <AttemptResultPage /> },
        ],
      },
      // Unknown URLs still render nothing, except the admin portal path that
      // the server configures (ADMIN_PORTAL_PATH); see AdminPortalGate.
      { path: '*', element: <AdminPortalGate /> },
    ],
  },
]);

const AppRoutes = () => {
  const { loading } = useContext(AuthContext);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-50 via-white to-brand-50">
        <div className="animate-pulse text-brand-500 font-semibold text-xl">Loading...</div>
      </div>
    );
  }

  return <RouterProvider router={router} />;
};

export default AppRoutes;
