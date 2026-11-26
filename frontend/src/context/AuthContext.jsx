import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi } from '../api/adminApi.js';
import {
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => getStoredUser());
  const [isChecking, setIsChecking] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setIsChecking(false);
      return null;
    }

    try {
      const response = await authApi.me();
      setUser(response.data);
      setStoredAuth(activeToken, response.data);
      return response.data;
    } catch {
      logout();
      return null;
    } finally {
      setIsChecking(false);
    }
  }, [logout]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [logout]);

  const login = useCallback(async ({ username, pin }) => {
    const response = await authApi.login({ username, pin });
    const { token: nextToken, user: nextUser } = response.data;
    setStoredAuth(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const verifyPin = useCallback(async ({ username, pin }) => {
    const response = await authApi.verifyPin({ username, pin });
    const { token: nextToken, user: nextUser } = response.data;
    setStoredAuth(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'ADMIN',
      isChecking,
      login,
      verifyPin,
      logout,
      refreshProfile,
    }),
    [token, user, isChecking, login, verifyPin, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
