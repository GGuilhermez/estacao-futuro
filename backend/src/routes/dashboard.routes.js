import { Router } from 'express';
import { createDashboardAlertsController, createDashboardController } from '../controllers/dashboard.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { dashboardService as defaultDashboardService } from '../services/dashboard.service.js';

export function createDashboardRouter({ authService = defaultAuthService, dashboardService = defaultDashboardService } = {}) {
  const router = Router();
  const authenticate = requireAuthentication(authService.authenticateAccessToken);
  const profiles = authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE');
  router.get('/dashboard', authenticate, profiles, createDashboardController(dashboardService));
  router.get('/dashboard/alertas', authenticate, profiles, createDashboardAlertsController(dashboardService));
  return router;
}
