export function createDashboardController({ dashboardService }) {
  return {
    admin: async (_req, res) => {
      const data = await dashboardService.getAdminDashboard();
      return res.status(200).json({ success: true, data });
    },

    me: async (req, res) => {
      const data = await dashboardService.getMemberDashboard(req.user.memberId);
      return res.status(200).json({ success: true, data });
    },
  };
}
