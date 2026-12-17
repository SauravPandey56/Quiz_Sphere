import apiClient from '../../../services/apiClient';
import { fetchAllQuizzes } from '../../../services/fetchAllQuizzes';

export const fetchUsers = async () => {
  const { data } = await apiClient.get('/api/users');
  return data;
};

export const fetchUserPerformance = async () => {
  const { data } = await apiClient.get('/api/users/performance');
  return data;
};

export const createUserByAdmin = async (payload) => {
  const { data } = await apiClient.post('/api/users/create', payload);
  return data;
};

export const toggleUserBlockById = async (id) => {
  const { data } = await apiClient.put(`/api/users/${id}/toggle-block`);
  return data;
};

export const deleteUserById = async (id) => {
  const { data } = await apiClient.delete(`/api/users/${id}`);
  return data;
};

export const fetchAdminQuizzes = () => fetchAllQuizzes(apiClient);

export const approveQuizById = async (id) => {
  const { data } = await apiClient.put(`/api/quizzes/${id}/approve`);
  return data;
};

export const scheduleQuizById = async (id, payload) => {
  const { data } = await apiClient.put(`/api/quizzes/${id}/schedule`, payload);
  return data;
};

export const executeQuizControl = async (id, action, payload = {}) => {
  const { data } = await apiClient.put(`/api/quizzes/${id}/${action}`, payload);
  return data;
};

export const handleQuizPermission = async (quizId, status) => {
  const { data } = await apiClient.post(`/api/quizzes/${quizId}/handle-permission`, { status });
  return data;
};

export const deleteQuizById = async (id) => {
  const { data } = await apiClient.delete(`/api/quizzes/${id}`);
  return data;
};

// E-07: admin-only correction of a candidate's campus/branch/semester/section.
export const correctAcademicDetails = async (id, payload) => {
  const { data } = await apiClient.put(`/api/users/${id}/academic-details`, payload);
  return data;
};

export const fetchAcademicDetailHistory = async (id) => {
  const { data } = await apiClient.get(`/api/users/${id}/academic-details/history`);
  return data;
};
