import { useCallback, useEffect, useState } from 'react';
import { authAPI } from '../services/api';
import { AuthContext } from './contexts';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(localStorage.getItem('bookstore_token'))
  );

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('bookstore_token');
    if (!token) {
      setAuthLoading(false);
      return;
    }

    try {
      const { data } = await authAPI.me();
      setUser(data.user);
      setCustomer(data.customer || null);
    } catch {
      localStorage.removeItem('bookstore_token');
      setUser(null);
      setCustomer(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem('bookstore_token');
      setUser(null);
      setCustomer(null);
      setAuthLoading(false);
    };
    window.addEventListener('bookstore:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('bookstore:unauthorized', handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('bookstore_token');
    if (!token) return;

    let active = true;
    authAPI
      .me()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user);
        setCustomer(data.customer || null);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem('bookstore_token');
        setUser(null);
        setCustomer(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async ({ email, password }) => {
    const { data } = await authAPI.login({ email, password });
    localStorage.setItem('bookstore_token', data.token);
    setUser(data.user);
    setCustomer(data.customer || null);
    return data;
  };

  const demoLogin = async (role) => {
    const { data } = await authAPI.demoLogin(role);
    localStorage.setItem('bookstore_token', data.token);
    setUser(data.user);
    setCustomer(data.customer || null);
    return data;
  };

  const register = async (payload) => {
    const { data } = await authAPI.register(payload);
    localStorage.setItem('bookstore_token', data.token);
    setUser(data.user);
    setCustomer(data.customer || null);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('bookstore_token');
    setUser(null);
    setCustomer(null);
  };

  const value = {
    user,
    customer,
    authLoading,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    isStaff: user?.role === 'staff',
    isCustomer: user?.role === 'customer',
    login,
    demoLogin,
    register,
    logout,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
