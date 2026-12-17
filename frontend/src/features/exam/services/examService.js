import apiClient from '../../../services/apiClient';

export const fetchAttemptById = async (attemptId) => {
  const { data } = await apiClient.get(`/api/attempts/${attemptId}`);
  return data;
};

export const fetchQuizQuestions = async (quizId) => {
  const { data } = await apiClient.get(`/api/quizzes/${quizId}/questions`);
  return data;
};

export const createQuizQuestion = async (quizId, payload) => {
  const { data } = await apiClient.post(`/api/quizzes/${quizId}/questions`, payload);
  return data;
};

export const updateQuizQuestion = async (quizId, questionId, payload) => {
  const { data } = await apiClient.put(`/api/quizzes/${quizId}/questions/${questionId}`, payload);
  return data;
};

export const deleteQuizQuestion = async (quizId, questionId) => {
  const { data } = await apiClient.delete(`/api/quizzes/${quizId}/questions/${questionId}`);
  return data;
};

export const fetchQuizStatus = async (deploymentOrQuizId) => {
  const { data } = await apiClient.get(`/api/quizzes/${deploymentOrQuizId}`);
  return data;
};

export const saveAttemptProgress = async (attemptId, responses, clientSeq) => {
  const { data } = await apiClient.patch(`/api/attempts/${attemptId}/save`, {
    responses,
    clientSeq,
  });
  return data;
};

export const submitAttempt = async (attemptId, responses) => {
  const { data } = await apiClient.post(`/api/attempts/${attemptId}/submit`, {
    responses,
  });
  return data;
};

export const duplicateQuizQuestion = async (quizId, questionId) => {
  const { data } = await apiClient.post(
    `/api/quizzes/${quizId}/questions/${questionId}/duplicate`
  );
  return data;
};

export const reorderQuizQuestions = async (quizId, questionIds) => {
  const { data } = await apiClient.put(`/api/quizzes/${quizId}/questions/reorder`, {
    questionIds,
  });
  return data;
};

export const bulkCreateQuizQuestions = async (quizId, questions) => {
  const { data } = await apiClient.post(`/api/quizzes/${quizId}/questions/bulk`, { questions });
  return data;
};
