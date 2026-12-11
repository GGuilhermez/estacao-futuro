import { Router } from 'express';
import { createEquipesController } from '../controllers/equipes.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { equipesService as defaultEquipesService } from '../services/equipes.service.js';

export function createEquipesRouter({
  authService = defaultAuthService,
  equipesService = defaultEquipesService,
} = {}) {
  const router = Router();
  const controller = createEquipesController(equipesService);
  router.use(requireAuthentication(authService.authenticateAccessToken));
  const teamProfiles = authorizeProfiles('ADMINISTRADOR', 'PROFESSOR', 'ESTUDANTE');
  const staffProfiles = authorizeProfiles('ADMINISTRADOR', 'PROFESSOR');

  router.get('/candidatos', staffProfiles, controller.candidates);
  router.get('/', teamProfiles, controller.list);
  router.post('/', staffProfiles, controller.create);
  router.get('/:id', teamProfiles, controller.getById);
  router.patch('/:id', staffProfiles, controller.update);
  router.put('/:id/orientador', authorizeProfiles('ADMINISTRADOR'), controller.assignAdvisor);
  router.post('/:id/encerrar', authorizeProfiles('ADMINISTRADOR'), controller.close);
  router.get('/:id/membros', teamProfiles, controller.listMembers);
  router.post('/:id/membros', staffProfiles, controller.addMember);
  router.delete('/:id/membros/:usuarioId', staffProfiles, controller.removeMember);

  return router;
}
