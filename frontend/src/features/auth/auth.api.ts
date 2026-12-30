import { apiClient } from "../../shared/api/client";
import type {
  ApiSuccess,
  AuthUser,
  ChangePasswordInput,
  LoginData,
  LoginInput,
  MessageData,
} from "../../shared/types/api";

export const authApi = {
  async login(input: LoginInput): Promise<LoginData> {
    const response = await apiClient.post<ApiSuccess<LoginData>>(
      "/auth/login",
      input,
    );
    return response.data.data;
  },

  async getMe(signal?: AbortSignal): Promise<AuthUser> {
    const response = await apiClient.get<ApiSuccess<AuthUser>>("/auth/me", { signal });
    if (!response.data?.data?.id) throw new Error("Respons profil tidak valid.");
    return response.data.data;
  },

  async changePassword(input: ChangePasswordInput): Promise<MessageData> {
    const response = await apiClient.patch<ApiSuccess<MessageData>>(
      "/auth/me/password",
      input,
    );
    return response.data.data;
  },

  async logout(): Promise<MessageData> {
    const response = await apiClient.post<ApiSuccess<MessageData>>(
      "/auth/logout",
    );
    return response.data.data;
  },
};
