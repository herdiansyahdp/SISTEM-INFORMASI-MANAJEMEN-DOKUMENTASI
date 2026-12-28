import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "../../features/auth/auth.api";
import { configureApiAuth } from "../../shared/api/client";
import { parseApiError, type ApiError } from "../../shared/api/errors";
import type { AuthUser, LoginInput } from "../../shared/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type LogoutResult = {
  ok: boolean;
  errorMessage?: string;
};

interface AuthContextValue {
  status: AuthStatus;
  accessToken: string | null;
  user: AuthUser | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (input: LoginInput) => Promise<AuthUser>;
  refreshProfile: () => Promise<AuthUser>;
  logout: () => Promise<LogoutResult>;
  endLocalSession: (notice?: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  // Penyimpanan token hanya di memori sesuai rekomendasi FRONTEND_GUIDE.md
  const tokenRef = useRef<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("unauthenticated");
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const endLocalSession = useCallback(
    (notice?: string) => {
      tokenRef.current = null;
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
      setSessionNotice(notice ?? null);
      queryClient.clear();
    },
    [queryClient],
  );

  const handleSessionInvalid = useCallback(
    (error: ApiError) => {
      // Hindari overwrite pesan jika pengguna memang sudah di luar sesi
      if (!tokenRef.current) return;

      const notice =
        error.code === "ACCOUNT_INACTIVE"
          ? "Akun kamu telah dinonaktifkan. Hubungi Administrator."
          : error.code === "TOKEN_REVOKED"
            ? "Sesi kamu telah berakhir atau dicabut. Silakan login kembali."
            : "Sesi kamu sudah tidak valid. Silakan login kembali.";

      endLocalSession(notice);
    },
    [endLocalSession],
  );

  const handleMustChangePassword = useCallback(() => {
    setUser((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
  }, []);

  useEffect(() => {
    configureApiAuth({
      getToken: () => tokenRef.current,
      onSessionInvalid: handleSessionInvalid,
      onMustChangePassword: handleMustChangePassword,
    });
  }, [handleSessionInvalid, handleMustChangePassword]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      // Bersihkan cache akun sebelumnya bila ada
      queryClient.clear();
      setSessionNotice(null);

      const data = await authApi.login(input);
      tokenRef.current = data.accessToken;
      setAccessToken(data.accessToken);
      setUser(data.user);
      setStatus("authenticated");
      return data.user;
    },
    [queryClient],
  );

  const refreshProfile = useCallback(async (): Promise<AuthUser> => {
    if (!tokenRef.current) {
      setStatus("unauthenticated");
      throw new Error("Tidak ada sesi aktif.");
    }

    const freshUser = await authApi.getMe();
    setUser(freshUser);
    setStatus("authenticated");
    return freshUser;
  }, []);

  const logout = useCallback(async (): Promise<LogoutResult> => {
    if (!tokenRef.current) {
      endLocalSession();
      return { ok: true };
    }

    try {
      await authApi.logout();
      endLocalSession();
      return { ok: true };
    } catch (rawError) {
      const apiError = parseApiError(rawError);
      // Jika token sudah tidak valid/dicabut di server, sesi memang sudah berakhir
      if (
        apiError.status === 401 &&
        (apiError.code === "TOKEN_REVOKED" ||
          apiError.code === "INVALID_TOKEN" ||
          apiError.code === "AUTHENTICATION_REQUIRED")
      ) {
        endLocalSession();
        return { ok: true };
      }

      // Jangan mengklaim token server sudah dicabut bila request gagal
      return {
        ok: false,
        errorMessage:
          "Pencabutan token di server belum dapat dikonfirmasi. Kamu tetap bisa mengakhiri sesi di browser ini.",
      };
    }
  }, [endLocalSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      accessToken,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      refreshProfile,
      logout,
      endLocalSession,
    }),
    [
      status,
      accessToken,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      refreshProfile,
      logout,
      endLocalSession,
    ],
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return context;
}
