import apiClient from './apiClient';

export const fetchSettings = async () => {
  const { data } = await apiClient.get('/api/settings');
  return data;
};

export const createSetting = async (payload) => {
  const { data } = await apiClient.post('/api/settings', payload);
  return data;
};

export const deleteSettingById = async (id) => {
  const { data } = await apiClient.delete(`/api/settings/${id}`);
  return data;
};
