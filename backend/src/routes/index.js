import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import healthRouter from './health.routes.js';
import { createUsersRouter } from './users.routes.js';
import { createSecretariasRouter } from './secretarias.routes.js';
import { createDesafiosRouter } from './desafios.routes.js';
import { createEquipesRouter } from './equipes.routes.js';
import { createPropostasRouter } from './propostas.routes.js';

export function createApiRouter({
  authService,
  usersService,
  secretariasService,
  desafiosService,
  equipesService,
  propostasService,
} = {}) {
  const apiRouter = Router();

  apiRouter.use('/auth', createAuthRouter({ authService }));
  apiRouter.use('/usuarios', createUsersRouter({ authService, usersService }));
  apiRouter.use('/secretarias', createSecretariasRouter({ authService, secretariasService }));
  apiRouter.use('/desafios', createDesafiosRouter({ authService, desafiosService }));
  apiRouter.use('/equipes', createEquipesRouter({ authService, equipesService }));
  apiRouter.use('/propostas', createPropostasRouter({ authService, propostasService }));
  apiRouter.use(healthRouter);

  return apiRouter;
}
