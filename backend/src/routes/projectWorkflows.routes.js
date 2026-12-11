import { Router } from 'express';
import { createProjectWorkflowsController } from '../controllers/projectWorkflows.controller.js';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { projectWorkflowsService as defaultService } from '../services/project-workflows.service.js';

export function createProjectWorkflowsRouter({ authService = defaultAuthService, service = defaultService } = {}) {
  const router = Router();
  const controller = createProjectWorkflowsController(service);
  const authenticate = requireAuthentication(authService.authenticateAccessToken);
  const readers = authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE');
  const projectEditors = authorizeProfiles('ADMINISTRADOR', 'GESTOR', 'PROFESSOR');
  const stageEditors = authorizeProfiles('ADMINISTRADOR', 'PROFESSOR');
  const foraDoEscopo = (_request, response) => response.status(404).json({ code: 'NOT_FOUND', message: 'Rota não encontrada.' });

  router.get('/projetos/:projetoId/etapas', authenticate, readers, controller.listStages);
  router.post('/projetos/:projetoId/etapas', authenticate, stageEditors, controller.createStage);
  router.patch('/etapas/:etapaId', authenticate, stageEditors, controller.updateStage);
  router.get('/projetos/:projetoId/entregas', authenticate, readers, controller.listDeliveries);
  router.post('/etapas/:etapaId/entregas', authenticate, authorizeProfiles('ESTUDANTE'), controller.createDelivery);
  router.patch('/entregas/:entregaId', authenticate, stageEditors, controller.updateDelivery);
  router.get('/projetos/:projetoId/indicadores', authenticate, readers, foraDoEscopo);
  router.post('/projetos/:projetoId/indicadores', authenticate, projectEditors, foraDoEscopo);
  router.patch('/indicadores/:indicadorId', authenticate, projectEditors, foraDoEscopo);
  router.get('/projetos/:projetoId/piloto', authenticate, readers, foraDoEscopo);
  router.put('/projetos/:projetoId/piloto', authenticate, projectEditors, foraDoEscopo);
  router.get('/projetos/:projetoId/memoria', authenticate, readers, foraDoEscopo);
  router.put('/projetos/:projetoId/memoria', authenticate, projectEditors, foraDoEscopo);
  return router;
}
