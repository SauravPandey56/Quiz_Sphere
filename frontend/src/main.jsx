import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import './index.css';
import App from './App.jsx';
import AppProviders from './app/AppProviders.jsx';

// Keep legacy direct-axios baseURL synchronized until Phase 5 migrates remaining pages.
axios.defaults.baseURL = import.meta.env.VITE_API_BASE_URL || '';

let rootElement = document.getElementById('root');
if (!rootElement) {
  rootElement = document.createElement('div');
  rootElement.id = 'root';
  document.body.appendChild(rootElement);
}

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>
);
