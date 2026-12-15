import apiClient from '../../../services/apiClient';

export const fetchCandidateQuizzes = async () => {
  const { data } = await apiClient.get('/api/quizzes');
  return data.quizzes || [];
};

export const fetchCandidateAttempts = async () => {
  const { data } = await apiClient.get('/api/attempts');
  return data || [];
};

export const fetchLeaderboard = async () => {
  const { data } = await apiClient.get('/api/attempts/leaderboard');
  return data || [];
};

export const fetchNotifications = async () => {
  const { data } = await apiClient.get('/api/notifications');
  return data || [];
};

export const markAllNotificationsRead = async () => {
  const { data } = await apiClient.put('/api/notifications/read-all');
  return data;
};

export const startQuizAttempt = async (deploymentId) => {
  const { data } = await apiClient.post('/api/attempts', { deploymentId });
  return data;
};
