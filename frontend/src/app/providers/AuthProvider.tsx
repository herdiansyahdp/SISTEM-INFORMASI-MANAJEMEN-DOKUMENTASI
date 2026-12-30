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
  user: AuthUser | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (input: LoginInput) => Promise<AuthUser>;
  refreshProfile: () => Promise<AuthUser>;
  logout: () => Promise<LogoutResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const userId = useRef<number | null>(null);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const endLocalSession = useCallback(
    (notice?: string) => {
      userId.current = null;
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
      if (!userId.current) return;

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
      getUserId: () => userId.current,
      onSessionInvalid: handleSessionInvalid,
      onMustChangePassword: handleMustChangePassword,
    });
  }, [handleSessionInvalid, handleMustChangePassword]);

  // Tunda router sampai server memvalidasi cookie. Gangguan koneksi bisa dicoba ulang.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    authApi.getMe(signal).then((profile) => {
      if (signal.aborted) return;
      userId.current = profile.id;
      setUser(profile);
      setStatus("authenticated");
    }).catch((error) => {
      if (signal.aborted) return;
      const { status, code } = parseApiError(error);
      if (status === 401 || (status === 403 && code === "ACCOUNT_INACTIVE")) {
        endLocalSession(code === "ACCOUNT_INACTIVE" ? "Akun dinonaktifkan." : undefined);
      } else {
        setRestoreFailed(true);
      }
    });
    return () => controller.abort();
  }, [endLocalSession]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      // Bersihkan cache akun sebelumnya bila ada
      queryClient.clear();
      setSessionNotice(null);

      const data = await authApi.login(input);
      userId.current = data.user.id;
      setUser(data.user);
      setStatus("authenticated");
      return data.user;
    },
    [queryClient],
  );

  const refreshProfile = useCallback(async (): Promise<AuthUser> => {
    if (!userId.current) {
      setStatus("unauthenticated");
      throw new Error("Tidak ada sesi aktif.");
    }

    const freshUser = await authApi.getMe();
    setUser(freshUser);
    setStatus("authenticated");
    return freshUser;
  }, []);

  const logout = useCallback(async (): Promise<LogoutResult> => {
    if (!userId.current) {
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
          "Pencabutan token di server belum dapat dikonfirmasi. Periksa koneksi lalu coba keluar lagi.",
      };
    }
  }, [endLocalSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      refreshProfile,
      logout,
    }),
    [
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      refreshProfile,
      logout,
    ],
  );

  if (restoreFailed) {
    return (
      <main className="fullscreen-center">
        <div role="alert">
          <p>Sesi belum bisa diperiksa. Periksa koneksi lalu coba lagi.</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Coba lagi
          </button>
        </div>
      </main>
    );
  }

  if (status === "loading") {
    return <div className="fullscreen-center" role="status">Memeriksa sesi…</div>;
  }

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
