import { apiClient } from "../../shared/api/client";
import type {
  AdminDashboardData,
  ApiSuccess,
  MemberDashboardData,
} from "../../shared/types/api";

export const dashboardApi = {
  async getAdminDashboard(): Promise<AdminDashboardData> {
    const response =
      await apiClient.get<ApiSuccess<AdminDashboardData>>("/dashboard/admin");
    return response.data.data;
  },

  async getMemberDashboard(): Promise<MemberDashboardData> {
    const response =
      await apiClient.get<ApiSuccess<MemberDashboardData>>("/dashboard/me");
    return response.data.data;
  },
};
