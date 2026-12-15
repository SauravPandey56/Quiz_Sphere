import React from 'react';
import ErrorBoundary from '../components/layout/ErrorBoundary.jsx';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../features/auth/context/AuthContext.jsx';

const AppProviders = ({ children }) => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default AppProviders;
