import apiClient from '../../../services/apiClient';
import { fetchAllQuizzes } from '../../../services/fetchAllQuizzes';

export const fetchExaminerQuizzes = () => fetchAllQuizzes(apiClient);

export const fetchExaminerStats = async () => {
  const { data } = await apiClient.get('/api/quizzes/examiner-stats');
  return data;
};

/** Attempts on the examiner's own quizzes (the server filters by role). */
export const fetchExaminerAttempts = async () => {
  const { data } = await apiClient.get('/api/attempts');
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
