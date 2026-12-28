import { apiClient } from "../../shared/api/client";
import type {
  AllocateEquipmentInput,
  ApiSuccess,
  CreateEventInput,
  EventEquipmentItem,
  EventItem,
  PaginatedData,
  ServiceItem,
  UpdateEventInput,
} from "../../shared/types/api";
import { DEFAULT_LIMIT, DEFAULT_PAGE } from "../../shared/utils/auth";

export const eventsApi = {
  async list(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): Promise<PaginatedData<EventItem>> {
    const response = await apiClient.get<ApiSuccess<PaginatedData<EventItem>>>(
      "/events",
      {
        params: { page, limit },
      },
    );
    return response.data.data;
  },

  async getById(id: number): Promise<EventItem> {
    const response = await apiClient.get<ApiSuccess<EventItem>>(
      `/events/${id}`,
    );
    return response.data.data;
  },

  async create(input: CreateEventInput): Promise<EventItem> {
    const response = await apiClient.post<ApiSuccess<EventItem>>(
      "/events",
      input,
    );
    return response.data.data;
  },

  async update(id: number, input: UpdateEventInput): Promise<EventItem> {
    const response = await apiClient.put<ApiSuccess<EventItem>>(
      `/events/${id}`,
      input,
    );
    return response.data.data;
  },

  async remove(id: number): Promise<{ id: number }> {
    const response = await apiClient.delete<ApiSuccess<{ id: number }>>(
      `/events/${id}`,
    );
    return response.data.data;
  },

  async listServices(): Promise<ServiceItem[]> {
    const response = await apiClient.get<
      ApiSuccess<{ items: ServiceItem[] }>
    >("/services");
    return response.data.data.items;
  },

  async listAllocations(eventId: number): Promise<EventEquipmentItem[]> {
    const response = await apiClient.get<
      ApiSuccess<{ items: EventEquipmentItem[] }>
    >(`/events/${eventId}/equipment`);
    return response.data.data.items;
  },

  async allocateEquipment(
    eventId: number,
    input: AllocateEquipmentInput,
  ): Promise<EventEquipmentItem> {
    const response = await apiClient.post<ApiSuccess<EventEquipmentItem>>(
      `/events/${eventId}/equipment`,
      input,
    );
    return response.data.data;
  },

  async removeAllocation(
    eventId: number,
    equipmentId: number,
  ): Promise<{ eventId: number; equipmentId: number }> {
    const response = await apiClient.delete<
      ApiSuccess<{ eventId: number; equipmentId: number }>
    >(`/events/${eventId}/equipment/${equipmentId}`);
    return response.data.data;
  },
};
