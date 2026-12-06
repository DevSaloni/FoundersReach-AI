import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, setAuthToken } from '../services/api';
import type { SafeUser, SystemStatus } from '../types';

interface AuthContextValue {
  user: SafeUser | null;
  systemStatus: SystemStatus | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SafeUser>;
  signup: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{
    user: SafeUser;
    verificationEmailSent: boolean;
    verificationNotice: string;
  }>;
  loginDemo: () => Promise<SafeUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: SafeUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.getSystemStatus(), api.getMe()])
      .then(([statusRes, meRes]) => {
        if (!active) return;
        if (statusRes.status === 'fulfilled') {
          setSystemStatus(statusRes.value);
        }
        if (meRes.status === 'fulfilled') {
          setUser(meRes.value.user);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const res = await api.signup({ name, email, password });
    setAuthToken(res.token);
    setUser(res.user);
    return {
      user: res.user,
      verificationEmailSent: res.verificationEmailSent,
      verificationNotice: res.verificationNotice,
    };
  }, []);

  const loginDemo = useCallback(async () => {
    const res = await api.loginDemo();
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.getMe();
    setUser(res.user);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        systemStatus,
        loading,
        login,
        signup,
        loginDemo,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
