import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './AuthContextValue';
import api from '../services/api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('reusego_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCurrentUser = async () => {
      const storedToken = localStorage.getItem('reusego_token');
      if (!storedToken) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        setUser(response.data.data.user || null);
        setToken(storedToken);
      } catch {
        localStorage.removeItem('reusego_token');
        localStorage.removeItem('reusego_user');
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    fetchCurrentUser();
  }, []);

  const login = async (userData, authToken) => {
    localStorage.setItem('reusego_token', authToken);
    localStorage.setItem('reusego_user', JSON.stringify(userData));
    setToken(authToken);
    setUser(userData);
  };

  const updateUser = useCallback((updatedUser) => {
    if (!user || !updatedUser || String(user._id) !== String(updatedUser._id)) return;
    const nextUser = { ...user, ...updatedUser };
    localStorage.setItem('reusego_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, [user]);

  const logout = async () => {
    const storedToken = localStorage.getItem('reusego_token');

    if (storedToken) {
      try {
        await api.post('/auth/logout');
      } catch (error) {
        console.warn('Logout request failed, but local session will be cleared.', error.message);
      }
    }

    localStorage.removeItem('reusego_token');
    localStorage.removeItem('reusego_user');
    setToken(null);
    setUser(null);
  };

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      login,
      logout,
      updateUser,
      isAuthenticated: Boolean(token && user),
    }),
    [user, token, loading, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
