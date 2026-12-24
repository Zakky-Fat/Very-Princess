"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  type AuthResponse,
  getAuthToken,
  removeAuthToken,
  signInWithStellar,
  storeAuthToken,
} from "@/lib/authService";

export interface User {
  publicKey: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
}

export interface AuthContextType extends AuthState {
  signIn: () => Promise<void>;
  signOut: () => void;
  checkAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function decodeJwtPayload(token: string): { publicKey?: string; exp?: number } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const part = parts[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json =
      typeof window !== "undefined"
        ? window.atob(base64)
        : Buffer.from(base64, "base64").toString("utf8");
    return JSON.parse(json) as { publicKey?: string; exp?: number };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    user: null,
    token: null,
    isLoading: true,
    error: null,
  });

  const signIn = useCallback(async () => {
    setAuthState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const authResponse: AuthResponse = await signInWithStellar();
      storeAuthToken(authResponse.token);
      setAuthState({
        isAuthenticated: true,
        user: authResponse.user,
        token: authResponse.token,
        isLoading: false,
        error: null,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Authentication failed";
      setAuthState((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
      }));
    }
  }, []);

  const signOut = useCallback(() => {
    removeAuthToken();
    const backendUrl =
      process.env["NEXT_PUBLIC_BACKEND_URL"] ??
      process.env["NEXT_PUBLIC_API_URL"] ??
      "http://localhost:3001";
    void fetch(`${backendUrl}/api/v1/auth/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});

    setAuthState({
      isAuthenticated: false,
      user: null,
      token: null,
      isLoading: false,
      error: null,
    });
  }, []);

  const checkAuth = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setAuthState({
        isAuthenticated: false,
        user: null,
        token: null,
        isLoading: false,
        error: null,
      });
      return;
    }

    const payload = decodeJwtPayload(token);
    if (
      !payload?.publicKey ||
      (payload.exp && payload.exp * 1000 < Date.now())
    ) {
      removeAuthToken();
      setAuthState({
        isAuthenticated: false,
        user: null,
        token: null,
        isLoading: false,
        error: null,
      });
      return;
    }

    setAuthState({
      isAuthenticated: true,
      user: { publicKey: payload.publicKey },
      token,
      isLoading: false,
      error: null,
    });
  }, []);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  return (
    <AuthContext.Provider
      value={{ ...authState, signIn, signOut, checkAuth }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export { AuthContext };
