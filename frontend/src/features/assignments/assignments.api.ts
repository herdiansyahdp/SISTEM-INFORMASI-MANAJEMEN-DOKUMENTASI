import { apiClient } from "../../shared/api/client";
import type {
  ApiSuccess,
  AssignmentInput,
  AssignmentItem,
  PaginatedData,
} from "../../shared/types/api";
import { DEFAULT_LIMIT, DEFAULT_PAGE } from "../../shared/utils/auth";

export const assignmentsApi = {
  async list(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): Promise<PaginatedData<AssignmentItem>> {
    const response = await apiClient.get<
      ApiSuccess<PaginatedData<AssignmentItem>>
    >("/assignments", {
      params: { page, limit },
    });
    return response.data.data;
  },

  async getById(id: number): Promise<AssignmentItem> {
    const response = await apiClient.get<ApiSuccess<AssignmentItem>>(
      `/assignments/${id}`,
    );
    return response.data.data;
  },

  async create(input: AssignmentInput): Promise<AssignmentItem> {
    const response = await apiClient.post<ApiSuccess<AssignmentItem>>(
      "/assignments",
      input,
    );
    return response.data.data;
  },

  async update(id: number, input: AssignmentInput): Promise<AssignmentItem> {
    const response = await apiClient.put<ApiSuccess<AssignmentItem>>(
      `/assignments/${id}`,
      input,
    );
    return response.data.data;
  },

  async remove(id: number): Promise<{ id: number }> {
    const response = await apiClient.delete<ApiSuccess<{ id: number }>>(
      `/assignments/${id}`,
    );
    return response.data.data;
  },
};
