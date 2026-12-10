import { createApp } from './app.js';
import { env } from './config/env.js';
import { disconnectPrisma } from './database/prisma.js';
import process from 'node:process';

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`Estação Futuro API disponível em http://localhost:${env.port}`);
});

server.on('error', (error) => {
  console.error('Não foi possível iniciar a API.', error);
  process.exitCode = 1;
});

let isShuttingDown = false;

function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Recebido ${signal}; encerrando a API.`);

  server.close(() => {
    disconnectPrisma().catch((error) => {
      console.error('Não foi possível encerrar a conexão com o banco de dados.', error);
      process.exitCode = 1;
    });
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
