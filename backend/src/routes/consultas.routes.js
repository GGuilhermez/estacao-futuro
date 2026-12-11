import { Router } from 'express';
import { createConsultasController } from '../controllers/consultas.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { consultasService as defaultService } from '../services/consultas.service.js';

export function createConsultasRouter({ authService = defaultAuthService, service = defaultService } = {}) {
  const router = Router();
  const controller = createConsultasController(service);
  const authenticate = requireAuthentication(authService.authenticateAccessToken);
  const readers = authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE');
  router.get('/consultas/exportar', authenticate, readers, controller.exportCsv);
  router.get('/consultas', authenticate, readers, controller.list);
  return router;
}
