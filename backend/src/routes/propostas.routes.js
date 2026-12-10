import { Router } from 'express';
import { createPropostasController } from '../controllers/propostas.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { propostasService as defaultPropostasService } from '../services/propostas.service.js';

export function createPropostasRouter({
  authService = defaultAuthService,
  propostasService = defaultPropostasService,
} = {}) {
  const router = Router();
  const controller = createPropostasController(propostasService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  const profiles = authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE');
  const students = authorizeProfiles('ESTUDANTE');

  router.get('/', profiles, controller.list);
  router.post('/', students, controller.create);
  router.get('/:id/versoes', profiles, controller.listVersions);
  router.get('/:id', profiles, controller.getById);
  router.patch('/:id', students, controller.update);
  router.post('/:id/enviar', students, controller.submit);

  return router;
}
