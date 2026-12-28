import axios from "axios";
import type { ApiErrorDetail, ApiErrorResponse } from "../types/api";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: ApiErrorDetail[];

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      details?: ApiErrorDetail[];
    } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.code = options.code ?? "UNKNOWN_ERROR";
    this.details = options.details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function parseApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const status = error.response?.status ?? 0;
    const payload = error.response?.data?.error;

    if (payload && typeof payload.code === "string") {
      return new ApiError(payload.message || "Terjadi kesalahan.", {
        status,
        code: payload.code,
        details: Array.isArray(payload.details) ? payload.details : undefined,
      });
    }

    if (!error.response) {
      return new ApiError(
        "Tidak dapat terhubung ke server. Periksa koneksi jaringan atau status backend.",
        {
          status: 0,
          code: "NETWORK_ERROR",
        },
      );
    }

    if (status >= 500) {
      return new ApiError(
        "Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.",
        {
          status,
          code: "INTERNAL_SERVER_ERROR",
        },
      );
    }

    return new ApiError("Permintaan gagal diproses.", {
      status,
      code: "REQUEST_FAILED",
    });
  }

  if (error instanceof Error) {
    return new ApiError(error.message || "Terjadi kesalahan yang tidak diketahui.");
  }

  return new ApiError("Terjadi kesalahan yang tidak diketahui.");
}

export function getFieldErrors(error: ApiError): Record<string, string> {
  if (!error.details?.length) {
    return {};
  }

  const mapped: Record<string, string> = {};

  for (const detail of error.details) {
    const key = detail.path.join(".");
    if (key && !mapped[key]) {
      mapped[key] = detail.message;
    }
  }

  return mapped;
}
