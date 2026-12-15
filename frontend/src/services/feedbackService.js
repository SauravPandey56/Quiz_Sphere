import apiClient from './apiClient';

export const submitFeedback = async (payload) => {
  const response = await apiClient.post('/api/feedback', payload);
  return response;
};

export const fetchFeedbacks = async () => {
  const { data } = await apiClient.get('/api/feedback');
  return data;
};

export const fetchUnreadFeedbackCount = async () => {
  const { data } = await apiClient.get('/api/feedback/unread-count');
  return data;
};

export const markFeedbackReadById = async (id) => {
  const { data } = await apiClient.put(`/api/feedback/${id}/read`);
  return data;
};

export const deleteFeedbackById = async (id) => {
  const { data } = await apiClient.delete(`/api/feedback/${id}`);
  return data;
};
