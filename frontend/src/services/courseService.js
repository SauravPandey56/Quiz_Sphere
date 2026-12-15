import apiClient from './apiClient';

export const fetchCourses = async () => {
  const { data } = await apiClient.get('/api/courses');
  return data;
};

export const createCourse = async (payload) => {
  const { data } = await apiClient.post('/api/courses', payload);
  return data;
};

export const deleteCourseById = async (id) => {
  const { data } = await apiClient.delete(`/api/courses/${id}`);
  return data;
};
