import apiClient from '../../../services/apiClient';

export const fetchExaminerQuizzes = async () => {
  const { data } = await apiClient.get('/api/quizzes');
  return data.quizzes;
};

export const fetchExaminerStats = async () => {
  const { data } = await apiClient.get('/api/quizzes/examiner-stats');
  return data;
};

export const createQuiz = async (payload) => {
  const { data } = await apiClient.post('/api/quizzes', payload);
  return data;
};

export const submitQuizForReview = async (quizId) => {
  const { data } = await apiClient.put(`/api/quizzes/${quizId}/submit-review`);
  return data;
};

export const requestQuizUpdatePermission = async (quizId, message) => {
  const { data } = await apiClient.post(`/api/quizzes/${quizId}/request-update`, { message });
  return data;
};
