import { Router } from 'express';
import { createProjetosController } from '../controllers/projetos.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { projetosService as defaultProjetosService } from '../services/projetos.service.js';

export function createProjetosRouter({ authService = defaultAuthService, projetosService = defaultProjetosService } = {}) {
  const router = Router();
  const controller = createProjetosController(projetosService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  router.get('/', authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE'), controller.list);
  router.get('/:id', authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE'), controller.getById);
  router.patch('/:id/status', authorizeProfiles('ADMINISTRADOR', 'PROFESSOR'), controller.updateStatus);
  router.post('/', authorizeProfiles('ADMINISTRADOR', 'GESTOR'), controller.create);
  return router;
}
