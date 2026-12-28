import { apiClient } from "../../shared/api/client";
import type {
  ApiSuccess,
  EquipmentInput,
  EquipmentItem,
  PaginatedData,
} from "../../shared/types/api";
import { DEFAULT_LIMIT, DEFAULT_PAGE } from "../../shared/utils/auth";

export const equipmentApi = {
  async list(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): Promise<PaginatedData<EquipmentItem>> {
    const response = await apiClient.get<
      ApiSuccess<PaginatedData<EquipmentItem>>
    >("/equipment", {
      params: { page, limit },
    });
    return response.data.data;
  },

  async getById(id: number): Promise<EquipmentItem> {
    const response = await apiClient.get<ApiSuccess<EquipmentItem>>(
      `/equipment/${id}`,
    );
    return response.data.data;
  },

  async create(input: EquipmentInput): Promise<EquipmentItem> {
    const response = await apiClient.post<ApiSuccess<EquipmentItem>>(
      "/equipment",
      input,
    );
    return response.data.data;
  },

  async update(id: number, input: EquipmentInput): Promise<EquipmentItem> {
    const response = await apiClient.put<ApiSuccess<EquipmentItem>>(
      `/equipment/${id}`,
      input,
    );
    return response.data.data;
  },

  async remove(id: number): Promise<{ id: number }> {
    const response = await apiClient.delete<ApiSuccess<{ id: number }>>(
      `/equipment/${id}`,
    );
    return response.data.data;
  },
};
