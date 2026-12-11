import { Router } from 'express';
import { createDesafiosController } from '../controllers/desafios.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { desafiosService as defaultDesafiosService } from '../services/desafios.service.js';

export function createDesafiosRouter({
  authService = defaultAuthService,
  desafiosService = defaultDesafiosService,
} = {}) {
  const router = Router();
  const controller = createDesafiosController(desafiosService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  const managers = authorizeProfiles('ADMINISTRADOR', 'GESTOR');
  const administration = authorizeProfiles('ADMINISTRADOR');

  router.get('/', controller.list);
  router.post('/', managers, controller.create);
  router.get('/:id', controller.getById);
  router.patch('/:id', managers, controller.update);
  router.post('/:id/submeter-revisao', authorizeProfiles('GESTOR'), controller.submitForReview);
  router.post('/:id/publicar', administration, controller.publish);
  router.post('/:id/devolver', administration, controller.returnForChanges);
  router.post('/:id/solicitar-decisao', authorizeProfiles('GESTOR'), controller.requestDecision);
  router.post('/:id/encerrar', authorizeProfiles('ADMINISTRADOR'), controller.close);
  router.post('/:id/cancelar', authorizeProfiles('ADMINISTRADOR'), controller.cancel);

  return router;
}
