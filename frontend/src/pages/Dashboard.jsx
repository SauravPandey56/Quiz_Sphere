import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from '../features/auth/context/AuthContext';
import ExaminerDashboardPage from '../features/examiner/pages/ExaminerDashboardPage';
import CandidateDashboardPage from '../features/candidate/pages/CandidateDashboardPage';

const Dashboard = () => {
  const { user, adminPortalPath } = useContext(AuthContext);

  // The admin dashboard lives only under the admin portal path (lazy-loaded
  // there by AdminPortalGate).
  if (user.role === 'admin') {
    return adminPortalPath ? <Navigate to={adminPortalPath} replace /> : null;
  }
  if (user.role === 'examiner') return <ExaminerDashboardPage />;
  return <CandidateDashboardPage />;
};

export default Dashboard;
