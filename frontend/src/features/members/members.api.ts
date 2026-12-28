import { apiClient } from "../../shared/api/client";
import type {
  ApiSuccess,
  MemberInput,
  MemberItem,
  PaginatedData,
} from "../../shared/types/api";
import { DEFAULT_LIMIT, DEFAULT_PAGE } from "../../shared/utils/auth";

export const membersApi = {
  async list(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): Promise<PaginatedData<MemberItem>> {
    const response = await apiClient.get<
      ApiSuccess<PaginatedData<MemberItem>>
    >("/members", {
      params: { page, limit },
    });
    return response.data.data;
  },

  async getById(id: number): Promise<MemberItem> {
    const response = await apiClient.get<ApiSuccess<MemberItem>>(
      `/members/${id}`,
    );
    return response.data.data;
  },

  async create(input: MemberInput): Promise<MemberItem> {
    const response = await apiClient.post<ApiSuccess<MemberItem>>(
      "/members",
      input,
    );
    return response.data.data;
  },

  async update(id: number, input: MemberInput): Promise<MemberItem> {
    const response = await apiClient.put<ApiSuccess<MemberItem>>(
      `/members/${id}`,
      input,
    );
    return response.data.data;
  },

  async remove(id: number): Promise<{ id: number }> {
    const response = await apiClient.delete<ApiSuccess<{ id: number }>>(
      `/members/${id}`,
    );
    return response.data.data;
  },
};
