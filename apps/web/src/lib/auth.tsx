import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api, extractApiError, onUnauthorized } from "./api";
import type { MetaResponse, UserProfile } from "./types";

interface AuthContextValue {
  user: UserProfile | null;
  meta: MetaResponse | null;
  isLoading: boolean;
  login: (input: { email: string; password: string }) => Promise<UserProfile>;
  register: (input: {
    email: string;
    name: string;
    password: string;
    homeCurrency?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshMeta: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshMeta = useCallback(async () => {
    const { data } = await api.GET("/api/v1/meta");
    if (data) {
      setMeta(data);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const { data, response } = await api.GET("/api/v1/auth/me");
    if (response.ok && data) {
      setUser(data);
    } else {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [metaRes, meRes] = await Promise.all([
          api.GET("/api/v1/meta"),
          api.GET("/api/v1/auth/me"),
        ]);
        if (!active) return;
        if (metaRes.data) setMeta(metaRes.data);
        if (meRes.response.ok && meRes.data) {
          setUser(meRes.data);
        } else {
          setUser(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    const unsubscribe = onUnauthorized(() => {
      setUser(null);
      queryClient.clear();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient]);

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      const { data, error } = await api.POST("/api/v1/auth/login", {
        body: { email: input.email, password: input.password, deviceName: "Web Browser" },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Invalid email or password"));
      }
      setUser(data.user);
      await refreshMeta();
      return data.user;
    },
    [refreshMeta],
  );

  const register = useCallback(
    async (input: { email: string; name: string; password: string; homeCurrency?: string }) => {
      const { data, error } = await api.POST("/api/v1/auth/register", {
        body: {
          email: input.email,
          name: input.name,
          password: input.password,
          homeCurrency: input.homeCurrency,
          deviceName: "Web Browser",
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Registration failed"));
      }
      setUser(data.user);
      await refreshMeta();
      return data.user;
    },
    [refreshMeta],
  );

  const logout = useCallback(async () => {
    try {
      await api.POST("/api/v1/auth/logout", { body: {} });
    } finally {
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        meta,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
        refreshMeta,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
