import React, { createContext, useState, useEffect } from 'react';
import {
  clearAuthToken,
  clearStoredUserInfo,
  getStoredUserInfo,
  setAuthToken,
  setStoredUserInfo,
} from '../../../services/apiClient';
import { loginRequest, registerRequest } from '../../../services/authService';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const parsed = getStoredUserInfo();
    if (parsed) {
      setUser(parsed);
      setAuthToken(parsed.token);
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const data = await loginRequest(email, password);
    setUser(data);
    setStoredUserInfo(data);
    setAuthToken(data.token);
    return data;
  };

  const register = async (userData) => {
    const data = await registerRequest(userData);
    setUser(data);
    setStoredUserInfo(data);
    setAuthToken(data.token);
    return data;
  };

  const updateUser = (updatedFields) => {
    setUser((prev) => {
      let existingToken = prev?.token;
      if (!existingToken) {
        existingToken = getStoredUserInfo()?.token;
      }
      const merged = { ...prev, ...updatedFields };
      if (existingToken) {
        merged.token = existingToken;
      }
      setStoredUserInfo(merged);
      return merged;
    });
  };

  const logout = () => {
    setUser(null);
    clearStoredUserInfo();
    clearAuthToken();
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, updateUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
