import axios from "axios";
import { parseApiError, type ApiError } from "./errors";

// Cookie HttpOnly harus tetap pada origin halaman, juga saat build lama
// masih menyediakan URL absolut backend melalui environment Netlify.
const base = import.meta.env.VITE_API_BASE_URL;
export const API_BASE_URL = base?.startsWith("/") && !base.startsWith("//")
  ? base.replace(/\/+$/, "")
  : "/api";

type UserIdGetter = () => number | null;
type SessionHandler = (error: ApiError) => void;

let getUserId: UserIdGetter = () => null;
let onSessionInvalid: SessionHandler | null = null;
let onMustChangePassword: SessionHandler | null = null;

/**
 * Hubungkan HTTP client dengan identitas akun aktif di AuthProvider.
 * Token tidak pernah disimpan di localStorage/sessionStorage atau URL.
 */
export function configureApiAuth(handlers: {
  getUserId: UserIdGetter;
  onSessionInvalid: SessionHandler;
  onMustChangePassword: SessionHandler;
}) {
  getUserId = handlers.getUserId;
  onSessionInvalid = handlers.onSessionInvalid;
  onMustChangePassword = handlers.onMustChangePassword;
}

const SESSION_INVALID_CODES = new Set([
  "AUTHENTICATION_REQUIRED",
  "INVALID_TOKEN",
  "TOKEN_REVOKED",
]);

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "X-Simdok-Session": "cookie",
    Accept: "application/json",
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const id = getUserId();
  if (id !== null) config.headers.set("X-Simdok-User", String(id));
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (rawError) => {
    const apiError = parseApiError(rawError);
    // Abaikan efek samping respons dari sesi sebelumnya atau pemulihan awal.
    const sentId = rawError?.config?.headers?.["X-Simdok-User"];
    if (!sentId || sentId !== String(getUserId())) return Promise.reject(apiError);

    if (apiError.status === 401) {
      // Jangan logout untuk INVALID_CREDENTIALS, INVALID_CURRENT_PASSWORD, atau MUST_CHANGE_PASSWORD
      if (apiError.code === "MUST_CHANGE_PASSWORD") {
        onMustChangePassword?.(apiError);
      } else if (SESSION_INVALID_CODES.has(apiError.code)) {
        onSessionInvalid?.(apiError);
      }
    } else if (
      apiError.status === 403 &&
      apiError.code === "ACCOUNT_INACTIVE"
    ) {
      // Jangan ganggu form login ketika error berasal dari upaya login
      const requestUrl = axios.isAxiosError(rawError)
        ? rawError.config?.url ?? ""
        : "";
      if (!requestUrl.includes("/auth/login")) {
        onSessionInvalid?.(apiError);
      }
    }

    return Promise.reject(apiError);
  },
);
