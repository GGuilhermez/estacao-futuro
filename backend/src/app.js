import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.middleware.js';
import { notFound } from './middlewares/notFound.middleware.js';
import apiRouter from './routes/index.js';

export function createApp() {
  const app = express();

  if (env.nodeEnv === 'development') {
    app.use(cors({
      origin: (origin, callback) => {
        callback(null, origin === env.frontendOrigin);
      },
    }));
  }

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
