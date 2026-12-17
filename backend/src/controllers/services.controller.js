export function createServicesController({ serviceService }) {
  return {
    list: async (_req, res) => {
      const data = await serviceService.list();
      return res.status(200).json({ success: true, data });
    },
  };
}
