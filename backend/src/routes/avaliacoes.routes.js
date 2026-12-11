import { Router } from 'express';
import { createAvaliacoesController } from '../controllers/avaliacoes.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { avaliacoesService as defaultAvaliacoesService } from '../services/avaliacoes.service.js';

export function createAvaliacoesRouter({ authService = defaultAuthService, avaliacoesService = defaultAvaliacoesService } = {}) {
  const router = Router();
  const controller = createAvaliacoesController(avaliacoesService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  router.use(authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE'));
  router.get('/designacoes', authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR'), controller.listAssignments);
  router.post('/designacoes', authorizeProfiles('ADMINISTRADOR'), controller.assign);
  router.get('/criterios', controller.listCriteria);
  router.get('/', controller.list);
  router.post('/:id/publicar', authorizeProfiles('ADMINISTRADOR'), controller.publish);
  router.post('/:id/devolver', authorizeProfiles('ADMINISTRADOR'), controller.returnForCorrection);
  router.post('/', authorizeProfiles('GESTOR', 'PROFESSOR'), controller.evaluate);
  return router;
}
