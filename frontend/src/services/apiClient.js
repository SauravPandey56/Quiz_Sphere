import axios from 'axios';

const USER_INFO_STORAGE_KEY = 'userInfo';

export const getStoredUserInfo = () => {
  try {
    const raw = localStorage.getItem(USER_INFO_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUserInfo = (userInfo) => {
  localStorage.setItem(USER_INFO_STORAGE_KEY, JSON.stringify(userInfo));
};

export const clearStoredUserInfo = () => {
  localStorage.removeItem(USER_INFO_STORAGE_KEY);
};

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
});

apiClient.interceptors.request.use(
  (config) => {
    if (!config.headers?.Authorization) {
      const stored = getStoredUserInfo();
      if (stored?.token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${stored.token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Keeps legacy direct-axios callers synchronized with the active JWT token
 * until all remaining pages are migrated to apiClient in Phase 5.
 */
export const setAuthToken = (token) => {
  if (token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete axios.defaults.headers.common['Authorization'];
  }
};

export const clearAuthToken = () => {
  delete axios.defaults.headers.common['Authorization'];
};

export default apiClient;
