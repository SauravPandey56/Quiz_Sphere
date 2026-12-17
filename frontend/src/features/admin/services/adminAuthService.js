import apiClient from '../../../services/apiClient';

// Admin portal API. The session token is an HttpOnly cookie set by the server;
// responses carry only the profile, the CSRF token and the portal path.
export const adminLoginRequest = async (email, password) => {
  const { data } = await apiClient.post('/api/admin/auth/login', { email, password });
  return data;
};

export const fetchAdminSession = async () => {
  const { data } = await apiClient.get('/api/admin/auth/me');
  return data;
};

export const adminLogoutRequest = async () => {
  const { data } = await apiClient.post('/api/admin/auth/logout');
  return data;
};

export const checkAdminPortalPath = async (path) => {
  const { data } = await apiClient.post('/api/admin/auth/portal-check', { path });
  return Boolean(data?.isAdminPortal);
};
