import { Router } from 'express';
import { createSecretariasController } from '../controllers/secretarias.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { secretariasService as defaultSecretariasService } from '../services/secretarias.service.js';

export function createSecretariasRouter({
  authService = defaultAuthService,
  secretariasService = defaultSecretariasService,
} = {}) {
  const router = Router();
  const controller = createSecretariasController(secretariasService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  const administrator = authorizeProfiles('ADMINISTRADOR');
  const management = authorizeProfiles('ADMINISTRADOR', 'GESTOR');

  router.get('/', management, controller.list);
  router.post('/', administrator, controller.create);
  router.get('/:id/gestores', administrator, controller.listManagers);
  router.post('/:id/gestores', administrator, controller.addManager);
  router.delete('/:id/gestores/:usuarioId', administrator, controller.removeManager);
  router.get('/:id', management, controller.getById);
  router.patch('/:id/status', administrator, controller.updateStatus);
  router.patch('/:id', administrator, controller.update);

  return router;
}
