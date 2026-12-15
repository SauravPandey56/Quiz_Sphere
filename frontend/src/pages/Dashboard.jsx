import React, { useContext } from 'react';
import { AuthContext } from '../features/auth/context/AuthContext';
import AdminDashboardPage from '../features/admin/pages/AdminDashboardPage';
import ExaminerDashboardPage from '../features/examiner/pages/ExaminerDashboardPage';
import CandidateDashboardPage from '../features/candidate/pages/CandidateDashboardPage';

const Dashboard = () => {
  const { user } = useContext(AuthContext);

  if (user.role === 'admin') return <AdminDashboardPage />;
  if (user.role === 'examiner') return <ExaminerDashboardPage />;
  return <CandidateDashboardPage />;
};

export default Dashboard;
