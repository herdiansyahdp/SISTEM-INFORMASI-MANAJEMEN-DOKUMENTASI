import axios from "axios";
import { parseApiError, type ApiError } from "./errors";

const DEFAULT_API_BASE_URL = "http://localhost:3000/api";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

type TokenGetter = () => string | null;
type SessionHandler = (error: ApiError) => void;

let getAccessToken: TokenGetter = () => null;
let onSessionInvalid: SessionHandler | null = null;
let onMustChangePassword: SessionHandler | null = null;

/**
 * Hubungkan HTTP client dengan state token in-memory di AuthProvider.
 * Token tidak pernah disimpan di localStorage/sessionStorage atau URL.
 */
export function configureApiAuth(handlers: {
  getToken: TokenGetter;
  onSessionInvalid: SessionHandler;
  onMustChangePassword: SessionHandler;
}) {
  getAccessToken = handlers.getToken;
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
    Accept: "application/json",
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (rawError) => {
    const apiError = parseApiError(rawError);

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
