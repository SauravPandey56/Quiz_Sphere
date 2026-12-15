import React, { useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthContext } from '../features/auth/context/AuthContext';
import LoginPage from '../features/auth/pages/LoginPage';
import RegisterPage from '../features/auth/pages/RegisterPage';
import Layout from '../components/layout/Layout';
import Dashboard from '../pages/Dashboard';
import CandidateAttemptPage from '../features/exam/pages/CandidateAttemptPage';
import AttemptResultPage from '../features/exam/pages/AttemptResultPage';
import QuestionBuilderPage from '../features/exam/pages/QuestionBuilderPage';

const AppRoutes = () => {
  const { user, loading } = useContext(AuthContext);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-cyan-50">
        <div className="animate-pulse text-indigo-500 font-semibold text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage />} />
        <Route path="/register" element={user ? <Navigate to="/" /> : <RegisterPage />} />

        {/* Protected Routes inside Layout */}
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/quizzes/:quizId/builder" element={<QuestionBuilderPage />} />
          <Route path="/attempt/:attemptId" element={<CandidateAttemptPage />} />
          <Route path="/attempt/:attemptId/result" element={<AttemptResultPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
