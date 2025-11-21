import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ApiError, apiRequest } from "../lib/api";
import type { ApiUser, AuthResponse, SystemFlags } from "../types";

interface AuthContextValue {
  user: ApiUser | null;
  token: string | null;
  loading: boolean;
  systemFlags: SystemFlags | null;
  login: (email: string, password: string, options?: { totpCode?: string; backupCode?: string }) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authorizedRequest: <T>(path: string, options?: RequestInit) => Promise<T>;
}

const TOKEN_KEY = "mannytransfer_token";
const USER_KEY = "mannytransfer_user";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [systemFlags, setSystemFlags] = useState<SystemFlags | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    const storedUser = localStorage.getItem(USER_KEY);

    if (storedToken) {
      setToken(storedToken);
    }

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser) as ApiUser);
      } catch {
        localStorage.removeItem(USER_KEY);
      }
    }

    setLoading(false);
  }, []);

  const persistSession = useCallback((nextToken: string | null, nextUser: ApiUser | null) => {
    if (nextToken) {
      localStorage.setItem(TOKEN_KEY, nextToken);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }

    if (nextUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      setSystemFlags(nextUser.system_flags ?? null);
    } else {
      localStorage.removeItem(USER_KEY);
      setSystemFlags(null);
    }

    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const fetchProfile = useCallback(async () => {
    if (!token) {
      return;
    }

    try {
      const response = await apiRequest<{ user: ApiUser }>("/auth/me", {}, token);
      persistSession(token, response.user);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        persistSession(null, null);
      }
    }
  }, [token, persistSession]);

  useEffect(() => {
    if (token && !user) {
      void fetchProfile();
    }
  }, [token, user, fetchProfile]);

  const login = useCallback(
    async (email: string, password: string, options?: { totpCode?: string; backupCode?: string }) => {
      const payload = await apiRequest<AuthResponse>(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            totp_code: options?.totpCode?.trim() || undefined,
            backup_code: options?.backupCode?.trim() || undefined,
          }),
        },
        null
      );

      persistSession(payload.token, payload.user);
    },
    [persistSession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const payload = await apiRequest<AuthResponse>(
        "/auth/register",
        {
          method: "POST",
          body: JSON.stringify({ name, email, password }),
        },
        null
      );

      persistSession(payload.token, payload.user);
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    if (token) {
      try {
        await apiRequest<{ message: string }>(
          "/auth/logout",
          {
            method: "POST",
          },
          token
        );
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) {
          throw error;
        }
      }
    }

    persistSession(null, null);
  }, [persistSession, token]);

  const refreshProfile = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  const authorizedRequest = useCallback(
    async <T,>(path: string, options: RequestInit = {}) => {
      if (!token) {
        throw new ApiError("Authentication required", 401);
      }

      try {
        return await apiRequest<T>(path, options, token);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await logout();
        }

        throw error;
      }
    },
    [token, logout]
  );

  const value = useMemo<AuthContextValue>(
  () => ({ user, token, loading, systemFlags, login, register, logout, refreshProfile, authorizedRequest }),
    [authorizedRequest, loading, login, logout, refreshProfile, register, systemFlags, token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
};
