import apiClient from './apiClient';

export const updateProfileRequest = async (payload) => {
  const { data } = await apiClient.put('/api/users/profile', payload);
  return data;
};
