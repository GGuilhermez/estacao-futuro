import { createApp } from './app.js';
import { env } from './config/env.js';
import process from 'node:process';

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`Estação Futuro API disponível em http://localhost:${env.port}`);
});

server.on('error', (error) => {
  console.error('Não foi possível iniciar a API.', error);
  process.exitCode = 1;
});
