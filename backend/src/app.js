import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.middleware.js';
import { withRequestContext } from './middlewares/requestContext.middleware.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { createApiRouter } from './routes/index.js';

export function createApp({
  authService,
  usersService,
  secretariasService,
  desafiosService,
  equipesService,
  propostasService,
  projetosService,
  avaliacoesService,
  projectWorkflowsService,
  dashboardService,
  consultasService,
} = {}) {
  const app = express();

  app.use(withRequestContext);
  app.use(cors({
    origin: (origin, callback) => {
      callback(null, origin === env.frontendOrigin ? env.frontendOrigin : false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['X-Request-Id'],
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', createApiRouter({
    authService,
    usersService,
    secretariasService,
    desafiosService,
    equipesService,
    propostasService,
    projetosService,
    avaliacoesService,
    projectWorkflowsService,
    dashboardService,
    consultasService,
  }));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
