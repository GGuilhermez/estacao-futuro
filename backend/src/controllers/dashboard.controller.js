export function createDashboardController(service) {
  return async (req, res, next) => {
    try { res.status(200).json(await service.getSummary(req.user)); } catch (error) { next(error); }
  };
}

export function createDashboardAlertsController(service) {
  return async (req, res, next) => {
    try { res.status(200).json(await service.getAlerts(req.user)); } catch (error) { next(error); }
  };
}
