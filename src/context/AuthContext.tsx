import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setAuthToken } from '../lib/api.ts';
import type { SafeUser } from '../types.ts';

interface AuthContextValue {
  user: SafeUser | null;
  sessionId: string | null;
  geminiAvailable: boolean;
  loading: boolean;
  unreadNotifications: number;
  setUnreadNotifications: (n: number) => void;
  refreshUser: () => Promise<void>;
  refreshNotificationCount: () => Promise<void>;
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    organization: string;
    roleTitle: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: true;
  }) => Promise<{ devVerificationToken?: string }>;
  logout: () => Promise<void>;
  updateUserLocally: (next: SafeUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [geminiAvailable, setGeminiAvailable] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshNotificationCount = useCallback(async () => {
    try {
      const res = await api.get<{ items: Array<{ isRead: boolean }> }>('/api/notifications');
      setUnreadNotifications(res.items.filter((n) => !n.isRead).length);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get<{
        user: SafeUser;
        sessionId: string;
        geminiAvailable: boolean;
      }>('/api/auth/me');
      setUser(res.user);
      setSessionId(res.sessionId);
      setGeminiAvailable(Boolean(res.geminiAvailable));
      await refreshNotificationCount();
    } catch {
      setUser(null);
      setSessionId(null);
      setUnreadNotifications(0);
    } finally {
      setLoading(false);
    }
  }, [refreshNotificationCount]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    const res = await api.post<{ user: SafeUser; sessionId: string; token: string }>(
      '/api/auth/login',
      { email, password, rememberMe },
    );
    setAuthToken(res.token);
    setUser(res.user);
    setSessionId(res.sessionId);
    await refreshNotificationCount();
  }, [refreshNotificationCount]);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      organization: string;
      roleTitle: string;
      password: string;
      confirmPassword: string;
      acceptedTerms: true;
    }) => {
      const res = await api.post<{
        user: SafeUser;
        sessionId: string;
        token: string;
        devVerificationToken?: string;
      }>('/api/auth/register', payload);
      setAuthToken(res.token);
      setUser(res.user);
      setSessionId(res.sessionId);
      await refreshNotificationCount();
      return { devVerificationToken: res.devVerificationToken };
    },
    [refreshNotificationCount],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // proceed with client sign-out even if session already expired
    }
    setAuthToken(null);
    setUser(null);
    setSessionId(null);
    setUnreadNotifications(0);
  }, []);

  const updateUserLocally = useCallback((next: SafeUser) => {
    setUser(next);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionId,
        geminiAvailable,
        loading,
        unreadNotifications,
        setUnreadNotifications,
        refreshUser,
        refreshNotificationCount,
        login,
        register,
        logout,
        updateUserLocally,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
