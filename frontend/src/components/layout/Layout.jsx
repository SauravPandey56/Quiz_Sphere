import React, { useContext } from 'react';
import { Outlet, Navigate, ScrollRestoration, useLocation } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import Chatbot from '../Chatbot';
import Footer from './Footer';

const FRAMED_ROLES = ['admin', 'examiner', 'candidate'];

const Layout = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();

  if (!user) return <Navigate to="/login" />;

  // Each page brings its own frame: dashboards use AppShell, the exam and the
  // question builder use focused full-screen layouts.
  if (FRAMED_ROLES.includes(user.role)) return <><ScrollRestoration /><Outlet /></>;

  // Fallback layout for any other authenticated role (currently none)
  const isAttemptScreen = location.pathname.includes('/attempt/');
  return (
    <div className="min-h-dvh flex flex-col">
      <main className="flex-1"><Outlet /></main>
      {!isAttemptScreen && <Footer />}
      {!isAttemptScreen && <Chatbot />}
    </div>
  );
};

export default Layout;
