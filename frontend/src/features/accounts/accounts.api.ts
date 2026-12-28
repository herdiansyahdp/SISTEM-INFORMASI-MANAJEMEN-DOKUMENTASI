import { apiClient } from "../../shared/api/client";
import type {
  AccountItem,
  ApiSuccess,
  CreateAccountInput,
  PaginatedData,
  UpdateAccountInput,
} from "../../shared/types/api";
import { DEFAULT_LIMIT, DEFAULT_PAGE } from "../../shared/utils/auth";

export const accountsApi = {
  async list(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): Promise<PaginatedData<AccountItem>> {
    const response = await apiClient.get<
      ApiSuccess<PaginatedData<AccountItem>>
    >("/admin/accounts", {
      params: { page, limit },
    });
    return response.data.data;
  },

  async create(input: CreateAccountInput): Promise<AccountItem> {
    const response = await apiClient.post<ApiSuccess<AccountItem>>(
      "/admin/accounts",
      input,
    );
    return response.data.data;
  },

  async update(id: number, input: UpdateAccountInput): Promise<AccountItem> {
    const response = await apiClient.patch<ApiSuccess<AccountItem>>(
      `/admin/accounts/${id}`,
      input,
    );
    return response.data.data;
  },
};
